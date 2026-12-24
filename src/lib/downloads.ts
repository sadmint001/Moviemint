import type { MediaType } from '../types';
import { env } from './env';
import { supabase } from './supabase';

export type DownloadQuality = 'All' | '1080p' | '720p' | '480p';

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

export interface AuraDownloadContext {
  aura_device_id: string;
  aura_session_id: string;
  aura_geo_context: string;
}

export function getAuraDownloadContext(): AuraDownloadContext {
  let deviceId = 'web-device';
  let sessionId = 'web-session';
  if (typeof window !== 'undefined') {
    deviceId = localStorage.getItem('aura_device_id') ?? '';
    if (!deviceId) {
      deviceId = crypto.randomUUID?.() ?? `dev-${Date.now()}`;
      localStorage.setItem('aura_device_id', deviceId);
    }
    sessionId = sessionStorage.getItem('aura_session_id') ?? '';
    if (!sessionId) {
      sessionId = crypto.randomUUID?.() ?? `sess-${Date.now()}`;
      sessionStorage.setItem('aura_session_id', sessionId);
    }
  }
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  const lang = typeof navigator !== 'undefined' ? navigator.language : 'en-US';
  return {
    aura_device_id: deviceId,
    aura_session_id: sessionId,
    aura_geo_context: `${lang};${tz}`,
  };
}

export function matchesDownloadQuality(name: string, quality: DownloadQuality): boolean {
  if (quality === 'All') return true;
  const lower = name.toLowerCase();
  if (quality === '1080p') return /1080p|fullhd|fhd/.test(lower);
  if (quality === '720p') return /720p|\bhd\b/.test(lower);
  if (quality === '480p') return /480p|sd|webrip/.test(lower);
  return true;
}

export async function getSignedStorageDownloadUrl(
  type: MediaType,
  tmdbId: number
): Promise<string | null> {
  if (!supabase) return null;
  try {
    const path = `${type}/${tmdbId}/master.m3u8`;
    const { data, error } = await supabase.storage
      .from('media')
      .createSignedUrl(path, 3600);
    if (error || !data?.signedUrl) return null;
    return data.signedUrl;
  } catch {
    return null;
  }
}

export async function searchTorrentio(params: {
  type: MediaType;
  tmdbId: number;
  imdbId?: string | null;
  title: string;
  season?: number;
  episode?: number;
}): Promise<TorrentResult[]> {
  const ctx = getAuraDownloadContext();
  const qs = new URLSearchParams({
    type: params.type,
    id: String(params.tmdbId),
    aura_device_id: ctx.aura_device_id,
    aura_session_id: ctx.aura_session_id,
    aura_geo_context: ctx.aura_geo_context,
  });
  if (params.imdbId) qs.set('imdbId', params.imdbId);
  if (params.type === 'tv') {
    qs.set('season', String(params.season ?? 1));
    qs.set('episode', String(params.episode ?? 1));
  }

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
  const ctx = getAuraDownloadContext();
  const response = await fetch(`${env.apiUrl}/api/scrape/resolve`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Aura-Device-Id': ctx.aura_device_id,
      'X-Aura-Session-Id': ctx.aura_session_id,
      'X-Aura-Geo-Context': ctx.aura_geo_context,
    },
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
  const ctx = getAuraDownloadContext();
  const response = await fetch(`${env.apiUrl}/api/torrent/prepare`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Aura-Device-Id': ctx.aura_device_id,
      'X-Aura-Session-Id': ctx.aura_session_id,
      'X-Aura-Geo-Context': ctx.aura_geo_context,
    },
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
