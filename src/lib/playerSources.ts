import type { MediaType, PlaybackSource, SubtitleTrack } from '../types';
import { env, hasBackend } from './env';

const SAMPLE_BASE = 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/';
const SAMPLE_MP4S = [
  'BigBuckBunny.mp4',
  'Sintel.mp4',
  'TearsOfSteel.mp4',
  'ElephantsDream.mp4',
  'ForBiggerBlazes.mp4',
  'ForBiggerEscapes.mp4',
  'ForBiggerFun.mp4',
  'ForBiggerJoyrides.mp4',
];

/**
 * Returns the playable sources for a title.
 *
 * - If VITE_API_URL is configured, your own MovieMint API is offered first
 *   (`/api/stream` — see docs/ARCHITECTURE.md for the contract).
 * - Demo HLS + MP4 sample streams (public Blender Foundation / Google sample
 *   videos) are always appended so the player works out of the box.
 */
export function getDemoSources(
  type: MediaType,
  id: number,
  season?: number | null,
  episode?: number | null
): PlaybackSource[] {
  const sources: PlaybackSource[] = [];

  const n = Math.abs(id);
  const first = SAMPLE_MP4S[n % SAMPLE_MP4S.length];
  const second = SAMPLE_MP4S[(n + 3) % SAMPLE_MP4S.length];

  sources.push(
    {
      id: 'demo-hls',
      label: 'Auto (HLS)',
      kind: 'hls',
      url: env.demoHlsUrl,
      quality: 'Adaptive',
      note: 'Demo stream · Big Buck Bunny (Blender Foundation, CC BY)',
    },
    {
      id: `demo-mp4-${first}`,
      label: 'MP4 · Mirror 1',
      kind: 'mp4',
      url: SAMPLE_BASE + first,
      quality: 'MP4',
      note: 'Demo stream · public sample video',
    },
    {
      id: `demo-mp4-${second}`,
      label: 'MP4 · Mirror 2',
      kind: 'mp4',
      url: SAMPLE_BASE + second,
      quality: 'MP4',
      note: 'Demo stream · public sample video',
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
  episode?: number | null
): PlaybackSource[] {
  return getDemoSources(type, id, season, episode);
}

export async function fetchPlaybackSources(
  type: MediaType,
  id: number,
  season?: number | null,
  episode?: number | null
): Promise<PlaybackSource[] | null> {
  if (!hasBackend()) return null;
  const qs = new URLSearchParams({ type, id: String(id) });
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
    if (!response.ok) return null;
    const payload: unknown = await response.json();
    if (!payload || typeof payload !== 'object' || !('sources' in payload) || !Array.isArray(payload.sources)) return null;
    const sources = payload.sources.filter((item): item is PlaybackSource => {
      if (!item || typeof item !== 'object') return false;
      const candidate = item as Record<string, unknown>;
      return typeof candidate.id === 'string' && typeof candidate.label === 'string' &&
        (candidate.kind === 'hls' || candidate.kind === 'mp4') && typeof candidate.url === 'string';
    });
    return sources.length > 0 ? sources : null;
  } catch {
    return null;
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
    const response = await fetch(`${env.apiUrl}/api/subtitles/search?${qs.toString()}`, { signal: controller.signal });
    if (!response.ok) return [];
    const payload: unknown = await response.json();
    if (!payload || typeof payload !== 'object' || !('tracks' in payload) || !Array.isArray(payload.tracks)) return [];
    return payload.tracks.filter((item): item is SubtitleTrack => {
      if (!item || typeof item !== 'object') return false;
      const track = item as Record<string, unknown>;
      return typeof track.id === 'string' && typeof track.label === 'string' && typeof track.language === 'string' && typeof track.url === 'string';
    });
  } catch {
    return [];
  } finally {
    window.clearTimeout(timeout);
  }
}
