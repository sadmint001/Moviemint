import { randomUUID } from 'node:crypto';
import { Readable } from 'node:stream';
import { resolveScrapedMedia } from './scraper.js';

export interface TorrentFileHandle {
  name: string;
  length: number;
  createReadStream: (opts?: { start?: number; end?: number }) => NodeJS.ReadableStream;
}

export interface TorrentJob {
  jobId: string;
  sourceType: 'magnet' | 'torrentUrl' | 'infoHash' | 'teraBoxUrl' | 'scrapeUrl';
  input: string;
  fileName: string;
  size: number;
  mimeType: string;
  createdAt: number;
  directUrl?: string;
  torrentFile?: TorrentFileHandle;
  cleanup?: () => void;
}

export interface PrepareTorrentInput {
  magnet?: string;
  torrentUrl?: string;
  infoHash?: string;
  teraBoxUrl?: string;
  scrapeUrl?: string;
}

export interface TorrentAdapter {
  resolveMagnetOrTorrent(
    uri: string
  ): Promise<{ file: TorrentFileHandle; cleanup: () => void }>;
}

const VIDEO_EXT_RE = /\.(mp4|mkv|webm|m4v|avi|mov)$/i;

export function inferMimeType(fileName: string): string {
  const lower = fileName.toLowerCase();
  if (lower.endsWith('.mp4') || lower.endsWith('.m4v')) return 'video/mp4';
  if (lower.endsWith('.webm')) return 'video/webm';
  if (lower.endsWith('.mkv')) return 'video/x-matroska';
  if (lower.endsWith('.avi')) return 'video/x-msvideo';
  if (lower.endsWith('.mov')) return 'video/quicktime';
  if (lower.endsWith('.m3u8')) return 'application/vnd.apple.mpegurl';
  return 'application/octet-stream';
}

export function selectLargestVideoFile<T extends { name: string; length: number }>(
  files: readonly T[]
): T | null {
  if (files.length === 0) return null;
  const videoFiles = files.filter((f) => VIDEO_EXT_RE.test(f.name));
  const pool = videoFiles.length > 0 ? videoFiles : files;
  return pool.reduce((best, current) => (current.length > best.length ? current : best), pool[0]);
}

async function defaultResolveMagnetOrTorrent(
  uri: string
): Promise<{ file: TorrentFileHandle; cleanup: () => void }> {
  const mod = (await import('webtorrent')) as unknown as {
    default: new () => {
      add: (
        id: string,
        cb: (torrent: {
          files: TorrentFileHandle[];
          destroy: (cb?: () => void) => void;
        }) => void
      ) => void;
      destroy: () => void;
    };
  };
  const WebTorrent = mod.default;
  const client = new WebTorrent();

  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      try {
        client.destroy();
      } catch {
        // ignore cleanup error
      }
      reject(new Error('Torrent metadata timeout'));
    }, 20000);

    client.add(uri, (torrent) => {
      clearTimeout(timer);
      const selected = selectLargestVideoFile(torrent.files);
      if (!selected) {
        client.destroy();
        reject(new Error('No files found in torrent'));
        return;
      }
      resolve({
        file: selected,
        cleanup: () => {
          try {
            torrent.destroy(() => client.destroy());
          } catch {
            // ignore
          }
        },
      });
    });
  });
}

export class TorrentJobStore {
  private readonly jobs = new Map<string, TorrentJob>();

  get(jobId: string): TorrentJob | undefined {
    return this.jobs.get(jobId);
  }

  set(job: TorrentJob): void {
    this.jobs.set(job.jobId, job);
  }

  delete(jobId: string): boolean {
    const job = this.jobs.get(jobId);
    if (!job) return false;
    job.cleanup?.();
    return this.jobs.delete(jobId);
  }

  async prepare(
    input: PrepareTorrentInput,
    publicApiUrl: string,
    deps: {
      fetchImpl?: typeof globalThis.fetch;
      torrentAdapter?: TorrentAdapter;
    } = {}
  ): Promise<{
    jobId: string;
    fileName: string;
    size: number;
    streamUrl: string;
    downloadUrl: string;
  }> {
    const jobId = randomUUID();
    const scrapeTarget = input.teraBoxUrl ?? input.scrapeUrl;

    if (scrapeTarget) {
      const sourceType = input.teraBoxUrl ? 'teraBoxUrl' : 'scrapeUrl';
      const scraped = await resolveScrapedMedia(scrapeTarget, deps.fetchImpl);
      const best = scraped.candidates[0];
      const urlPath = new URL(best.url).pathname;
      const fileName =
        urlPath.split('/').filter(Boolean).pop() || `${scraped.title || 'media'}.mp4`;
      const size = best.size ?? 0;

      this.jobs.set(jobId, {
        jobId,
        sourceType,
        input: scrapeTarget,
        fileName,
        size,
        mimeType: best.contentType || inferMimeType(fileName),
        createdAt: Date.now(),
        directUrl: best.url,
      });

      const streamUrl = `${publicApiUrl}/api/torrent/stream?jobId=${encodeURIComponent(jobId)}`;
      return {
        jobId,
        fileName,
        size,
        streamUrl,
        downloadUrl: `${streamUrl}&download=1`,
      };
    }

    let uri = input.magnet ?? input.torrentUrl;
    let sourceType: TorrentJob['sourceType'] = input.magnet ? 'magnet' : 'torrentUrl';
    if (!uri && input.infoHash) {
      sourceType = 'infoHash';
      uri = `magnet:?xt=urn:btih:${encodeURIComponent(input.infoHash)}`;
    }
    if (!uri) {
      throw new Error('Missing magnet, torrentUrl, infoHash, teraBoxUrl, or scrapeUrl');
    }

    const adapter = deps.torrentAdapter ?? {
      resolveMagnetOrTorrent: defaultResolveMagnetOrTorrent,
    };
    const { file, cleanup } = await adapter.resolveMagnetOrTorrent(uri);

    this.jobs.set(jobId, {
      jobId,
      sourceType,
      input: uri,
      fileName: file.name,
      size: file.length,
      mimeType: inferMimeType(file.name),
      createdAt: Date.now(),
      torrentFile: file,
      cleanup,
    });

    const streamUrl = `${publicApiUrl}/api/torrent/stream?jobId=${encodeURIComponent(jobId)}`;
    return {
      jobId,
      fileName: file.name,
      size: file.length,
      streamUrl,
      downloadUrl: `${streamUrl}&download=1`,
    };
  }
}

export function createTestStreamFromBuffer(data: Buffer): TorrentFileHandle['createReadStream'] {
  return (opts) => {
    const start = opts?.start ?? 0;
    const end = opts?.end !== undefined ? opts.end + 1 : data.length;
    return Readable.from(data.subarray(start, end));
  };
}
