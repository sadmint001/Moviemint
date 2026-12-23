import type { MediaType, PlaybackSource, SubtitleTrack } from '../types';
import { env, hasBackend } from './env';
import { buildProviderSources } from './streamProviders';

const PUBLIC_MP4_URLS: Record<string, string> = {
  'w3c-big-buck-bunny': 'https://www.w3schools.com/html/mov_bbb.mp4',
  'mdn-flower': 'https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4',
  'test-videos-big-buck-bunny': 'https://test-videos.co.uk/vids/bigbuckbunny/mp4/h264/720/Big_Buck_Bunny_720_10s_1MB.mp4',
};
const SAMPLE_MP4S = Object.keys(PUBLIC_MP4_URLS);

/**
 * Returns the final fallback demo sources for a title.
 */
export function getDemoSources(
  _type: MediaType,
  id: number,
  _season?: number | null,
  _episode?: number | null
): PlaybackSource[] {
  const sources: PlaybackSource[] = [];

  const n = Math.abs(id);
  const first = SAMPLE_MP4S[n % SAMPLE_MP4S.length];
  const second = SAMPLE_MP4S[(n + 3) % SAMPLE_MP4S.length];

  const hlsUrl = hasBackend()
    ? `${env.apiUrl}/api/m3u8-proxy?url=${encodeURIComponent(env.demoHlsUrl)}`
    : env.demoHlsUrl;
  const mp4Url = (key: string) =>
    hasBackend()
      ? `${env.apiUrl}/api/demo/mp4?mirror=${encodeURIComponent(key)}`
      : PUBLIC_MP4_URLS[key];

  sources.push(
    {
      id: 'demo-hls',
      label: 'Demo · Auto (HLS)',
      kind: 'hls',
      url: hlsUrl,
      quality: 'Adaptive',
      note: 'Fallback demo stream · Big Buck Bunny (Blender Foundation, CC BY)',
    },
    {
      id: `demo-mp4-${first}`,
      label: 'Demo · MP4 Mirror 1',
      kind: 'mp4',
      url: mp4Url(first),
      quality: 'MP4',
      note: 'Fallback demo stream · public sample video',
    },
    {
      id: `demo-mp4-${second}`,
      label: 'Demo · MP4 Mirror 2',
      kind: 'mp4',
      url: mp4Url(second),
      quality: 'MP4',
      note: 'Fallback demo stream · public sample video',
    }
  );

  return sources;
}

export function isDemoSource(source: PlaybackSource): boolean {
  return source.id.startsWith('demo-');
}

export function getSources(
  type: MediaType,
  id: number,
  season?: number | null,
  episode?: number | null,
  imdbId?: string | null,
  subtitles?: SubtitleTrack[]
): PlaybackSource[] {
  const embedSources = buildProviderSources({
    tmdbId: id,
    imdbId,
    type,
    season,
    episode,
    subtitles: subtitles?.map((t) => ({ url: t.url, label: t.label })),
  });
  return [...embedSources, ...getDemoSources(type, id, season, episode)];
}

export type PlaybackResolution =
  | { status: 'ok'; sources: PlaybackSource[] }
  | { status: 'none'; error: string }
  | { status: 'unreachable' };

/**
 * Resolves playback sources in Aura order:
 * 1. Third-party embed providers (vidlink, vidsrc, embedmaster) by TMDB/IMDb ID
 * 2. Optional owned/configured sources from the backend API
 * 3. Demo clip fallback at the end
 *
 * Never blocks playback when /api/playback has no configured licensed source.
 */
export async function resolvePlaybackSources(
  type: MediaType,
  id: number,
  season?: number | null,
  episode?: number | null,
  imdbId?: string | null,
  subtitles?: SubtitleTrack[]
): Promise<PlaybackResolution> {
  const embedSources = buildProviderSources({
    tmdbId: id,
    imdbId,
    type,
    season,
    episode,
    subtitles: subtitles?.map((t) => ({ url: t.url, label: t.label })),
  });
  const demoSources = getDemoSources(type, id, season, episode);

  if (!hasBackend()) {
    return { status: 'ok', sources: [...embedSources, ...demoSources] };
  }

  const qs = new URLSearchParams({ type, id: String(id) });
  if (imdbId) qs.set('imdbId', imdbId);
  if (type === 'tv') {
    qs.set('season', String(season ?? 1));
    qs.set('episode', String(episode ?? 1));
  }

  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 3000);
  try {
    const response = await fetch(`${env.apiUrl}/api/playback?${qs.toString()}`, {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    });
    if (!response.ok) {
      return { status: 'ok', sources: [...embedSources, ...demoSources] };
    }
    const payload: unknown = await response.json();
    const rawSources =
      payload && typeof payload === 'object' && 'sources' in payload && Array.isArray(payload.sources)
        ? payload.sources
        : [];
    const ownedSources = rawSources.filter((item): item is PlaybackSource => {
      if (!item || typeof item !== 'object') return false;
      const candidate = item as Record<string, unknown>;
      return (
        typeof candidate.id === 'string' &&
        typeof candidate.label === 'string' &&
        (candidate.kind === 'hls' || candidate.kind === 'mp4' || candidate.kind === 'embed') &&
        typeof candidate.url === 'string'
      );
    });
    return { status: 'ok', sources: [...embedSources, ...ownedSources, ...demoSources] };
  } catch {
    return { status: 'ok', sources: [...embedSources, ...demoSources] };
  } finally {
    window.clearTimeout(timeout);
  }
}

export async function fetchSubtitleTracks(
  type: MediaType,
  id: number,
  season?: number | null,
  episode?: number | null
): Promise<SubtitleTrack[]> {
  if (!hasBackend()) return [];
  const qs = new URLSearchParams({ type, id: String(id), languages: 'en,es' });
  if (type === 'tv') {
    qs.set('season', String(season ?? 1));
    qs.set('episode', String(episode ?? 1));
  }
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 3000);
  try {
    const response = await fetch(`${env.apiUrl}/api/subtitles/search?${qs.toString()}`, {
      signal: controller.signal,
    });
    if (!response.ok) return [];
    const payload: unknown = await response.json();
    if (!payload || typeof payload !== 'object' || !('tracks' in payload) || !Array.isArray(payload.tracks)) {
      return [];
    }
    return payload.tracks.filter((item): item is SubtitleTrack => {
      if (!item || typeof item !== 'object') return false;
      const track = item as Record<string, unknown>;
      return (
        typeof track.id === 'string' &&
        typeof track.label === 'string' &&
        typeof track.language === 'string' &&
        typeof track.url === 'string'
      );
    });
  } catch {
    return [];
  } finally {
    window.clearTimeout(timeout);
  }
}
