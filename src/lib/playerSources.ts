import type { MediaType, PlaybackSource } from '../types';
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
export function getSources(
  type: MediaType,
  id: number,
  season?: number | null,
  episode?: number | null
): PlaybackSource[] {
  const sources: PlaybackSource[] = [];

  if (hasBackend()) {
    const qs = new URLSearchParams({ type, id: String(id) });
    if (type === 'tv') {
      qs.set('season', String(season ?? 1));
      qs.set('episode', String(episode ?? 1));
    }
    sources.push({
      id: 'api-hls',
      label: 'MovieMint Direct',
      kind: 'hls',
      url: `${env.apiUrl}/api/stream?${qs.toString()}`,
      quality: 'Auto',
      note: 'Streamed from your MovieMint API',
    });
  }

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
