import { EMBEDMASTER_PLAYER_ID } from '../config/keys';
import type { PlaybackSource } from '../types';

export interface StreamLookup {
  tmdbId: number;
  imdbId?: string | null;
  type: 'movie' | 'tv';
  season?: number | null;
  episode?: number | null;
  subtitles?: Array<{ url: string; label: string }>;
}

export type StreamProviderId = 'vidlink' | 'embedmaster' | 'twoembed' | 'multiembed';

export interface StreamProvider {
  id: StreamProviderId;
  label: string;
  quality: '4K' | 'HD';
  buildUrl(input: StreamLookup): string;
}

export interface EmbedMasterOptions {
  skin?: 'aurora' | 'onyx';
  welcomePage?: 'on' | 'off';
  autoplay?: 'on' | 'off';
}

/**
 * Independent URL templates for verified working embed servers.
 */
export const PROVIDER_TEMPLATES = {
  vidlink: {
    baseUrl: 'https://vidlink.pro',
    moviePath: (tmdbId: number) => `/movie/${tmdbId}`,
    tvPath: (tmdbId: number, season: number, episode: number) =>
      `/tv/${tmdbId}/${season}/${episode}`,
  },
  embedmaster: {
    baseUrl: 'https://embedmaster.link',
  },
  twoEmbed: {
    baseUrl: 'https://www.2embed.cc',
  },
  multiembed: {
    baseUrl: 'https://multiembed.mov',
  },
} as const;

function idOrTmdb(input: StreamLookup): string {
  return input.imdbId?.startsWith('tt') ? input.imdbId : String(input.tmdbId);
}

export function buildVidlinkUrl(input: StreamLookup): string {
  const s = input.season ?? 1;
  const e = input.episode ?? 1;
  const path =
    input.type === 'tv'
      ? PROVIDER_TEMPLATES.vidlink.tvPath(input.tmdbId, s, e)
      : PROVIDER_TEMPLATES.vidlink.moviePath(input.tmdbId);
  return `${PROVIDER_TEMPLATES.vidlink.baseUrl}${path}`;
}

export function buildEmbedMasterUrl(
  input: StreamLookup,
  options: EmbedMasterOptions = {
    skin: 'onyx',
    welcomePage: 'off',
    autoplay: 'on',
  }
): string {
  const id = idOrTmdb(input);
  const playerPrefix = EMBEDMASTER_PLAYER_ID
    ? `/${encodeURIComponent(EMBEDMASTER_PLAYER_ID)}`
    : '';

  const path =
    input.type === 'tv'
      ? `${playerPrefix}/tv/${encodeURIComponent(id)}/${input.season ?? 1}/${input.episode ?? 1}`
      : `${playerPrefix}/movie/${encodeURIComponent(id)}`;

  const params = new URLSearchParams();
  for (const subtitle of input.subtitles ?? []) {
    params.append('sub_url[]', subtitle.url);
    params.append('sub_label[]', subtitle.label);
  }
  if (options.skin) params.set('skin', options.skin);
  if (options.welcomePage) params.set('welcome_page', options.welcomePage);
  if (options.autoplay) params.set('autoplay', options.autoplay);

  const query = params.toString();
  return `${PROVIDER_TEMPLATES.embedmaster.baseUrl}${path}${query ? `?${query}` : ''}`;
}

export const STREAM_PROVIDERS: readonly StreamProvider[] = [
  {
    id: 'vidlink',
    label: 'VidLink',
    quality: '4K',
    buildUrl: buildVidlinkUrl,
  },
  {
    id: 'embedmaster',
    label: 'EmbedMaster',
    quality: '4K',
    buildUrl: (input) => buildEmbedMasterUrl(input),
  },
  {
    id: 'twoembed',
    label: '2Embed',
    quality: 'HD',
    buildUrl: (input) =>
      input.type === 'tv'
        ? `${PROVIDER_TEMPLATES.twoEmbed.baseUrl}/embedtv/${input.tmdbId}&s=${input.season ?? 1}&e=${input.episode ?? 1}`
        : `${PROVIDER_TEMPLATES.twoEmbed.baseUrl}/embed/${idOrTmdb(input)}`,
  },
  {
    id: 'multiembed',
    label: 'MultiEmbed',
    quality: 'HD',
    buildUrl: (input) =>
      input.type === 'tv'
        ? `${PROVIDER_TEMPLATES.multiembed.baseUrl}/?video_id=${input.tmdbId}&tmdb=1&s=${input.season ?? 1}&e=${input.episode ?? 1}`
        : `${PROVIDER_TEMPLATES.multiembed.baseUrl}/?video_id=${input.tmdbId}&tmdb=1`,
  },
];

const FAILURE_TTL_MS = 5 * 60 * 1000;
const recentFailures = new Map<StreamProviderId, number>();

export function markProviderFailed(id: StreamProviderId): void {
  recentFailures.set(id, Date.now());
}

export function clearProviderFailure(id: StreamProviderId): void {
  recentFailures.delete(id);
}

export function isProviderDeprioritized(id: StreamProviderId, now = Date.now()): boolean {
  const failedAt = recentFailures.get(id);
  if (!failedAt) return false;
  if (now - failedAt > FAILURE_TTL_MS) {
    recentFailures.delete(id);
    return false;
  }
  return true;
}

export function getOrderedProviders(now = Date.now()): StreamProvider[] {
  const healthy: StreamProvider[] = [];
  const deprioritized: StreamProvider[] = [];
  for (const provider of STREAM_PROVIDERS) {
    if (isProviderDeprioritized(provider.id, now)) {
      deprioritized.push(provider);
    } else {
      healthy.push(provider);
    }
  }
  return [...healthy, ...deprioritized];
}

export function buildProviderSources(input: StreamLookup): PlaybackSource[] {
  return getOrderedProviders().map((provider) => ({
    id: `embed-${provider.id}`,
    label: provider.label,
    kind: 'embed',
    url: provider.buildUrl(input),
    quality: provider.quality,
    note: `Server · ${provider.label}`,
  }));
}
