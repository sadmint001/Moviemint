import type { MediaType } from '../types';
import { env } from './env';

export interface TorrentResult {
  id: string;
  name: string;
  size: string;
  seeders: number;
  magnet: string;
  torrentUrl: string;
}

export interface ScrapeCandidate {
  url: string;
  label: string;
  contentType?: string;
  size?: number;
  kind: 'mp4' | 'hls' | 'download';
}

export interface PreparedTorrentJob {
  jobId: string;
  fileName: string;
  size: number;
  streamUrl: string;
  downloadUrl: string;
}

export async function searchTorrentio(params: {
  type: MediaType;
  tmdbId: number;
  imdbId?: string | null;
  title: string;
  season?: number;
  episode?: number;
}): Promise<TorrentResult[]> {
  const qs = new URLSearchParams({
    type: params.type,
    id: String(params.tmdbId),
  });
  if (params.imdbId) qs.set('imdbId', params.imdbId);
  if (params.type === 'tv') {
    qs.set('season', String(params.season ?? 1));
    qs.set('episode', String(params.episode ?? 1));
  }

  // Try backend /api/download/options first, then direct Torrentio index.
  try {
    const res = await fetch(`${env.apiUrl}/api/download/options?${qs.toString()}`);
    if (res.ok) {
      const data = (await res.json()) as { options?: TorrentResult[] };
      if (Array.isArray(data.options) && data.options.length > 0) {
        return data.options;
      }
    }
  } catch {
    // Fall through to direct browser Torrentio query
  }

  const stremioType = params.type === 'tv' ? 'series' : 'movie';
  const idBase = params.imdbId?.startsWith('tt') ? params.imdbId : String(params.tmdbId);
  const stremioId =
    params.type === 'tv'
      ? `${idBase}:${params.season ?? 1}:${params.episode ?? 1}`
      : idBase;

  const response = await fetch(
    `https://torrentio.strem.fun/stream/${stremioType}/${encodeURIComponent(stremioId)}.json`
  );
  if (!response.ok) {
    throw new Error(`Torrentio search failed (HTTP ${response.status})`);
  }
  const payload = (await response.json()) as {
    streams?: Array<{ name?: string; title?: string; infoHash?: string }>;
  };
  return (payload.streams ?? [])
    .filter((s) => Boolean(s.infoHash))
    .slice(0, 12)
    .map((s, idx) => {
      const rawTitle = s.title ?? s.name ?? `${params.title} #${idx + 1}`;
      const seederMatch = rawTitle.match(/👤\s*(\d+)/);
      const sizeMatch = rawTitle.match(/💾\s*([^\s\n]+(?:\s*[GMK]B)?)/i);
      const hash = s.infoHash!;
      return {
        id: `torrentio-${hash}-${idx}`,
        name: rawTitle.split('\n')[0] || `${params.title} Release`,
        size: sizeMatch?.[1] ?? 'Unknown',
        seeders: seederMatch ? Number(seederMatch[1]) : 0,
        magnet: `magnet:?xt=urn:btih:${hash}&dn=${encodeURIComponent(params.title)}`,
        torrentUrl: `https://itorrents.org/torrent/${hash.toUpperCase()}.torrent`,
      };
    });
}

export async function resolveTeraBoxLink(url: string): Promise<{
  title?: string;
  candidates: ScrapeCandidate[];
}> {
  const response = await fetch(`${env.apiUrl}/api/scrape/resolve`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ url }),
  });
  const data = (await response.json().catch(() => ({}))) as {
    error?: string;
    message?: string;
    title?: string;
    candidates?: ScrapeCandidate[];
  };
  if (!response.ok) {
    throw new Error(data.message || data.error || `Scrape failed (HTTP ${response.status})`);
  }
  return {
    title: data.title,
    candidates: data.candidates ?? [],
  };
}

export async function prepareBackendStream(params: {
  magnet?: string;
  torrentUrl?: string;
  teraBoxUrl?: string;
  scrapeUrl?: string;
}): Promise<PreparedTorrentJob> {
  const response = await fetch(`${env.apiUrl}/api/torrent/prepare`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  const data = (await response.json().catch(() => ({}))) as PreparedTorrentJob & {
    error?: string;
    message?: string;
  };
  if (!response.ok) {
    throw new Error(data.message || data.error || `Prepare failed (HTTP ${response.status})`);
  }
  return data;
}
