import Fastify, { type FastifyInstance } from 'fastify';
import cors from '@fastify/cors';
import helmet from '@fastify/helmet';
import rateLimit from '@fastify/rate-limit';
import { randomUUID } from 'node:crypto';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import path from 'node:path';
import { z } from 'zod';
import { loadPlaybackSources } from './config.js';
import { assertPublicUrl } from './security.js';
import { resolveScrapedMedia, ScrapeError } from './scraper.js';
import { createToken, verifyToken } from './signing.js';
import { TorrentJobStore, type TorrentAdapter } from './torrent.js';
import type { ApiConfig, PlaybackSourceConfig } from './types.js';

export interface ApiDependencies {
  now?: () => number;
  fetch?: typeof globalThis.fetch;
  torrentAdapter?: TorrentAdapter;
  assertPublicUrl?: (url: URL) => Promise<void>;
}

interface ResolvedSource { key: string; kind: 'hls' | 'mp4'; url: string; label: string; quality?: string; note?: string; config: PlaybackSourceConfig }

function sourceKey(source: PlaybackSourceConfig, kind: 'hls' | 'mp4', index: number): string {
  const episode = source.type === 'tv' ? `s${source.season ?? 1}e${source.episode ?? 1}` : '';
  return `${source.type}-${source.id}${episode}-${kind}-${index}`;
}

export function buildApp(config: ApiConfig, deps: ApiDependencies = {}): FastifyInstance {
  const app = Fastify({ logger: false, requestIdHeader: 'x-request-id', genReqId: () => randomUUID() });
  const sources = loadPlaybackSources(config.playbackSourcesFile);
  const now = deps.now ?? (() => Math.floor(Date.now() / 1000));
  const fetchImpl = deps.fetch ?? globalThis.fetch;
  const checkPublicUrl = deps.assertPublicUrl ?? assertPublicUrl;
  const jobStore = new TorrentJobStore();

  app.register(helmet, { crossOriginResourcePolicy: false, contentSecurityPolicy: false });
  app.register(cors, {
    origin: (origin, callback) => {
      const allowed = !origin || origin === config.siteOrigin || origin === 'http://127.0.0.1:5173' || origin === 'http://localhost:5173';
      callback(null, allowed);
    },
    methods: ['GET', 'POST', 'OPTIONS'],
    allowedHeaders: ['Range', 'Content-Type', 'Authorization'],
    exposedHeaders: ['Content-Range', 'Accept-Ranges', 'Content-Length'],
  });
  app.register(rateLimit, { global: true, max: 120, timeWindow: '1 minute' });

  app.addHook('onRequest', (request, _reply, done) => { (request as typeof request & { startedAt: number }).startedAt = Date.now(); done(); });
  app.addHook('onResponse', (request, reply, done) => {
    const startedAt = (request as typeof request & { startedAt: number }).startedAt ?? Date.now();
    app.log.info({ requestId: request.id, method: request.method, path: request.routeOptions.url || request.url.split('?')[0], status: reply.statusCode, durationMs: Date.now() - startedAt }, 'request');
    done();
  });

  function resolveConfigured(type: 'movie' | 'tv', id: number, season?: number, episode?: number): ResolvedSource[] {
    return sources.flatMap((source, sourceIndex) => {
      if (source.type !== type || source.id !== id) return [];
      if (type === 'tv' && (source.season !== season || source.episode !== episode)) return [];
      const out: ResolvedSource[] = [];
      if (source.hlsUrl) out.push({ key: sourceKey(source, 'hls', sourceIndex), kind: 'hls', url: source.hlsUrl, label: source.label, quality: 'Adaptive', note: 'Owned signed HLS source', config: source });
      if (source.mp4Url) out.push({ key: sourceKey(source, 'mp4', sourceIndex), kind: 'mp4', url: source.mp4Url, label: source.label, quality: 'MP4', note: 'Owned signed MP4 source', config: source });
      return out;
    });
  }

  function withSignedUrl(resolved: ResolvedSource): { id: string; label: string; kind: 'hls' | 'mp4'; url: string; quality?: string; note?: string } {
    const token = createToken(resolved.key, resolved.kind, config.tokenTtlSeconds, config.signingSecret, now());
    return { id: resolved.key, label: resolved.label, kind: resolved.kind, url: `${config.publicApiUrl}/api/play/${encodeURIComponent(token)}`, quality: resolved.quality, note: resolved.note };
  }

  app.get('/api/health', async () => ({ ok: true, service: 'moviemint-api', playbackSources: sources.length, supabase: Boolean(config.supabaseUrl && config.supabaseServiceRoleKey) }));

  const playbackQuery = z.object({ type: z.enum(['movie', 'tv']), id: z.coerce.number().int().positive(), season: z.coerce.number().int().positive().optional(), episode: z.coerce.number().int().positive().optional() });

  app.get('/api/playback', async (request, reply) => {
    const parsed = playbackQuery.safeParse(request.query);
    if (!parsed.success) return reply.code(400).send({ error: 'invalid_request', details: parsed.error.issues });
    const q = parsed.data;
    if (q.type === 'tv' && (!q.season || !q.episode)) return reply.code(400).send({ error: 'invalid_request', details: [{ message: 'season and episode are required for tv' }] });
    const resolved = resolveConfigured(q.type, q.id, q.season, q.episode);
    return reply.send({
      sources: resolved.map(withSignedUrl),
      fallback: resolved.length === 0 ? 'embed' : undefined,
      expiresAt: now() + config.tokenTtlSeconds,
    });
  });

  app.get('/api/stream', async (request, reply) => {
    const parsed = playbackQuery.safeParse(request.query);
    if (!parsed.success) return reply.code(400).send({ error: 'invalid_request', details: parsed.error.issues });
    const q = parsed.data;
    if (q.type === 'tv' && (!q.season || !q.episode)) return reply.code(400).send({ error: 'invalid_request', details: [{ message: 'season and episode are required for tv' }] });
    const resolved = resolveConfigured(q.type, q.id, q.season, q.episode);
    const preferred = resolved.find((s) => s.kind === 'hls') ?? resolved[0];
    if (!preferred) return reply.code(404).send({ error: 'no_licensed_source' });
    const signed = withSignedUrl(preferred);
    return reply.redirect(signed.url, 302);
  });

  app.get('/api/play/:token', async (request, reply) => {
    const token = (request.params as { token: string }).token;
    const verified = verifyToken(token, config.signingSecret, now());
    if (!verified.ok) return reply.code(403).send({ error: verified.reason });
    const key = verified.payload.src;
    const matches: Array<{ key: string; kind: 'hls' | 'mp4'; url: string }> = [];
    for (const [sourceIndex, source] of sources.entries()) {
      const kind = verified.payload.typ;
      if (kind === 'hls' && source.hlsUrl) matches.push({ key: sourceKey(source, 'hls', sourceIndex), kind: 'hls', url: source.hlsUrl });
      if (kind === 'mp4' && source.mp4Url) matches.push({ key: sourceKey(source, 'mp4', sourceIndex), kind: 'mp4', url: source.mp4Url });
    }
    const match = matches.find((source) => source.key === key);
    if (!match) return reply.code(403).send({ error: 'invalid_token' });
    try {
      const mediaUrl = new URL(match.url);
      await assertPublicUrl(mediaUrl);
      const upstream = await fetchImpl(mediaUrl, { headers: request.headers.range ? { Range: String(request.headers.range) } : {} });
      if (!upstream.ok && upstream.status !== 206) return reply.code(502).send({ error: 'upstream_unavailable' });
      if (upstream.headers.get('content-type')) reply.header('Content-Type', upstream.headers.get('content-type')!);
      for (const header of ['Content-Length', 'Content-Range', 'Accept-Ranges', 'ETag', 'Last-Modified']) {
        const value = upstream.headers.get(header.toLowerCase());
        if (value) reply.header(header, value);
      }
      reply.header('Cache-Control', 'private, no-store');
      return reply.code(upstream.status).send(upstream.body);
    } catch {
      return reply.code(502).send({ error: 'upstream_unavailable' });
    }
  });

  app.get('/api/m3u8-proxy', async (request, reply) => {
    const raw = (request.query as { url?: string }).url;
    if (!raw) return reply.code(400).send({ error: 'invalid_request' });
    let mediaUrl: URL;
    try {
      mediaUrl = new URL(raw);
    } catch {
      return reply.code(400).send({ error: 'invalid_request' });
    }
    if (mediaUrl.protocol !== 'https:' && mediaUrl.protocol !== 'http:') {
      return reply.code(400).send({
        error: 'invalid_request',
        details: [{ message: 'Only HTTP/HTTPS URLs are allowed' }],
      });
    }
    try {
      await checkPublicUrl(mediaUrl);
    } catch {
      return reply.code(400).send({
        error: 'invalid_request',
        details: [{ message: 'Private or unresolved media host' }],
      });
    }

    const forwardHeaders: Record<string, string> = {
      'User-Agent':
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
      Referer: mediaUrl.origin,
      Origin: mediaUrl.origin,
    };
    if (request.headers.range) {
      forwardHeaders.Range = String(request.headers.range);
    }

    const candidateUrls = [
      mediaUrl.toString(),
      `https://corsproxy.io/?url=${encodeURIComponent(mediaUrl.toString())}`,
      `https://api.allorigins.win/raw?url=${encodeURIComponent(mediaUrl.toString())}`,
    ];

    let upstream: Response | null = null;
    for (const candidate of candidateUrls) {
      try {
        const res = await fetchImpl(candidate, {
          headers: candidate === mediaUrl.toString() ? forwardHeaders : undefined,
        });
        if (res.ok || res.status === 206) {
          upstream = res;
          break;
        }
      } catch {
        // Try next proxy fallback
      }
    }

    if (!upstream) {
      return reply.code(502).send({ error: 'upstream_unavailable' });
    }

    reply.header('Access-Control-Allow-Origin', '*');
    const contentType = upstream.headers.get('content-type') ?? '';
    const isBinaryExt = /\.(m4s|ts|mp4|aac|webm|mkv)$/i.test(mediaUrl.pathname);
    const isPlaylist =
      /\.m3u8$/i.test(mediaUrl.pathname) || /mpegurl/i.test(contentType);

    if (!isPlaylist && (/^(video|audio)\//i.test(contentType) || isBinaryExt)) {
      if (contentType) reply.header('Content-Type', contentType);
      for (const header of ['Content-Length', 'Content-Range', 'Accept-Ranges']) {
        const val = upstream.headers.get(header.toLowerCase());
        if (val) reply.header(header, val);
      }
      if (!upstream.headers.get('accept-ranges')) {
        reply.header('Accept-Ranges', 'bytes');
      }
      reply.header('Cache-Control', 'private, no-store');
      const bytes = await upstream.arrayBuffer();
      return reply.code(upstream.status).send(Buffer.from(bytes));
    }

    const text = await upstream.text();
    const base = mediaUrl;
    const rewriteUri = (uri: string): string => {
      const normalized = uri.startsWith('//') ? `${base.protocol}${uri}` : uri;
      const absolute = new URL(normalized, base).toString();
      return `${config.publicApiUrl}/api/m3u8-proxy?url=${encodeURIComponent(absolute)}`;
    };

    const rewritten = text
      .split(/\r?\n/)
      .map((line) => {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith('#')) {
          return line.replace(/URI="([^"]+)"/g, (_match, uri: string) => {
            return `URI="${rewriteUri(uri)}"`;
          });
        }
        return rewriteUri(trimmed);
      })
      .join('\n');

    reply.header('Content-Type', 'application/vnd.apple.mpegurl; charset=utf-8');
    reply.header('Cache-Control', 'private, max-age=60');
    return reply.send(rewritten);
  });

  app.get('/api/subtitles/search', async (request, reply) => {
    const query = z.object({ type: z.enum(['movie','tv']), id: z.coerce.number().int().positive(), season: z.coerce.number().int().positive().optional(), episode: z.coerce.number().int().positive().optional(), languages: z.string().optional() }).safeParse(request.query);
    if (!query.success) return reply.code(400).send({ error: 'invalid_request', details: query.error.issues });
    const q = query.data;
    const prefix = q.type === 'tv' ? `${q.type}-${q.id}-s${q.season ?? 1}e${q.episode ?? 1}` : `${q.type}-${q.id}`;
    const tracks: Array<{ id: string; label: string; language: string; source: 'local'; url: string }> = [];
    if (existsSync(config.subtitleDir)) {
      for (const file of readdirSync(config.subtitleDir)) {
        const match = file.match(/^(.+?)\.([a-z]{2})\.vtt$/i);
        if (!match) continue;
        const [, base, language] = match;
        if (base === prefix || (q.type === 'movie' && base === `movie-${q.id}`)) {
          tracks.push({ id: `${base}-${language}`.replace(/[^a-z0-9-]/gi, '-').toLowerCase(), label: language === 'en' ? 'English' : language === 'es' ? 'Español' : language.toUpperCase(), language, source: 'local', url: `${config.publicApiUrl}/api/subtitles/${encodeURIComponent(`${base}-${language}`)}.vtt` });
        }
      }
    }
    const matched = sources.find((source) => source.type === q.type && source.id === q.id && (q.type === 'movie' || (source.season === q.season && source.episode === q.episode)));
    for (const subtitle of matched?.subtitles ?? []) {
      const base = path.basename(subtitle.file, '.vtt');
      const id = base.replace(/[^a-z0-9-]/gi, '-').toLowerCase();
      if (!tracks.some((track) => track.id === id)) tracks.push({ id, label: subtitle.label, language: subtitle.language, source: 'local', url: `${config.publicApiUrl}/api/subtitles/${encodeURIComponent(id)}.vtt` });
    }
    const languages = q.languages?.split(',').map((v) => v.trim()).filter(Boolean);
    return reply.send({ tracks: languages?.length ? tracks.filter((track) => languages.includes(track.language)) : tracks });
  });

  app.get('/api/subtitles/:id.vtt', async (request, reply) => {
    const id = (request.params as { id: string }).id;
    if (!/^[a-z0-9-]{1,80}$/i.test(id)) return reply.code(404).send({ error: 'subtitle_not_found' });
    const files = existsSync(config.subtitleDir) ? readdirSync(config.subtitleDir) : [];
    const file = files.find((name) => name.replace(/[^a-z0-9-]/gi, '-').toLowerCase().includes(id.toLowerCase())) ?? null;
    if (!file) return reply.code(404).send({ error: 'subtitle_not_found' });
    try {
      const content = readFileSync(path.join(config.subtitleDir, file), 'utf8');
      reply.header('Content-Type', 'text/vtt; charset=utf-8');
      reply.header('Access-Control-Allow-Origin', '*');
      reply.header('Cache-Control', 'private, max-age=300');
      return reply.send(content);
    } catch { return reply.code(404).send({ error: 'subtitle_not_found' }); }
  });

  app.post('/api/scrape/resolve', async (request, reply) => {
    const parsed = z.object({ url: z.string().url() }).safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: 'invalid_request', details: parsed.error.issues });
    }
    try {
      const result = await resolveScrapedMedia(parsed.data.url, fetchImpl, checkPublicUrl);
      return reply.send(result);
    } catch (err) {
      if (err instanceof ScrapeError) {
        return reply.code(err.statusCode).send({ error: err.code, message: err.message });
      }
      return reply.code(502).send({ error: 'scrape_failed', message: 'Failed to resolve URL' });
    }
  });

  app.post('/api/torrent/prepare', async (request, reply) => {
    const parsed = z
      .object({
        magnet: z.string().min(1).optional(),
        torrentUrl: z.string().url().optional(),
        infoHash: z.string().min(8).optional(),
        teraBoxUrl: z.string().url().optional(),
        scrapeUrl: z.string().url().optional(),
      })
      .refine(
        (d) => Boolean(d.magnet || d.torrentUrl || d.infoHash || d.teraBoxUrl || d.scrapeUrl),
        'One of magnet, torrentUrl, infoHash, teraBoxUrl, or scrapeUrl is required'
      )
      .safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: 'invalid_request', details: parsed.error.issues });
    }
    try {
      const result = await jobStore.prepare(parsed.data, config.publicApiUrl, {
        fetchImpl,
        torrentAdapter: deps.torrentAdapter,
      });
      return reply.send(result);
    } catch (err) {
      if (err instanceof ScrapeError) {
        return reply.code(err.statusCode).send({ error: err.code, message: err.message });
      }
      return reply.code(502).send({
        error: 'torrent_prepare_failed',
        message: err instanceof Error ? err.message : 'Failed to prepare stream',
      });
    }
  });

  app.get('/api/torrent/stream', async (request, reply) => {
    const query = z
      .object({
        jobId: z.string().min(1),
        download: z.string().optional(),
      })
      .safeParse(request.query);
    if (!query.success) {
      return reply.code(400).send({ error: 'invalid_request' });
    }
    const job = jobStore.get(query.data.jobId);
    if (!job) {
      return reply.code(404).send({ error: 'job_not_found' });
    }

    if (query.data.download === '1') {
      reply.header(
        'Content-Disposition',
        `attachment; filename="${job.fileName.replace(/"/g, '')}"`
      );
    }

    if (job.directUrl) {
      try {
        const upstream = await fetchImpl(job.directUrl, {
          headers: request.headers.range ? { Range: String(request.headers.range) } : {},
        });
        if (!upstream.ok && upstream.status !== 206) {
          return reply.code(502).send({ error: 'upstream_unavailable' });
        }
        reply.header('Content-Type', upstream.headers.get('content-type') ?? job.mimeType);
        reply.header('Accept-Ranges', 'bytes');
        for (const h of ['Content-Length', 'Content-Range']) {
          const val = upstream.headers.get(h.toLowerCase());
          if (val) reply.header(h, val);
        }
        reply.raw.on('close', () => {
          if (!request.headers.range) {
            jobStore.delete(job.jobId);
          }
        });
        return reply.code(upstream.status).send(upstream.body);
      } catch {
        return reply.code(502).send({ error: 'upstream_unavailable' });
      }
    }

    const file = job.torrentFile;
    if (!file) {
      return reply.code(404).send({ error: 'job_not_found' });
    }

    const total = file.length;
    const rangeHeader = request.headers.range;
    reply.header('Content-Type', job.mimeType);
    reply.header('Accept-Ranges', 'bytes');

    if (rangeHeader) {
      const match = /^bytes=(\d+)-(\d*)$/.exec(String(rangeHeader));
      if (!match) {
        return reply.code(416).header('Content-Range', `bytes */${total}`).send();
      }
      const start = Number(match[1]);
      const end = match[2] ? Math.min(Number(match[2]), total - 1) : total - 1;
      if (start >= total || start > end) {
        return reply.code(416).header('Content-Range', `bytes */${total}`).send();
      }
      const chunkSize = end - start + 1;
      reply.header('Content-Range', `bytes ${start}-${end}/${total}`);
      reply.header('Content-Length', String(chunkSize));
      const stream = file.createReadStream({ start, end });
      reply.raw.on('close', () => {
        if ('destroy' in stream && typeof stream.destroy === 'function') {
          stream.destroy();
        }
      });
      return reply.code(206).send(stream);
    }

    reply.header('Content-Length', String(total));
    const stream = file.createReadStream();
    reply.raw.on('close', () => {
      if ('destroy' in stream && typeof stream.destroy === 'function') {
        stream.destroy();
      }
      jobStore.delete(job.jobId);
    });
    return reply.code(200).send(stream);
  });

  app.get('/api/download/options', async (request, reply) => {
    const query = z
      .object({
        type: z.enum(['movie', 'tv']),
        id: z.coerce.number().int().positive(),
        imdbId: z.string().optional(),
        season: z.coerce.number().int().positive().optional(),
        episode: z.coerce.number().int().positive().optional(),
      })
      .safeParse(request.query);
    if (!query.success) {
      return reply.code(400).send({ error: 'invalid_request', details: query.error.issues });
    }
    const q = query.data;
    const imdb = q.imdbId?.startsWith('tt') ? q.imdbId : undefined;
    const stremioType = q.type === 'tv' ? 'series' : 'movie';
    const stremioId =
      q.type === 'tv'
        ? `${imdb ?? q.id}:${q.season ?? 1}:${q.episode ?? 1}`
        : `${imdb ?? q.id}`;

    const options: Array<{
      id: string;
      name: string;
      size: string;
      seeders: number;
      magnet: string;
      torrentUrl: string;
      source: 'torrentio';
    }> = [];

    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 4000);
      const res = await fetchImpl(
        `https://torrentio.strem.fun/stream/${stremioType}/${encodeURIComponent(stremioId)}.json`,
        { signal: controller.signal }
      );
      clearTimeout(timer);
      if (res.ok) {
        const data = (await res.json()) as {
          streams?: Array<{ name?: string; title?: string; infoHash?: string }>;
        };
        for (const [idx, s] of (data.streams ?? []).slice(0, 12).entries()) {
          if (!s.infoHash) continue;
          const titleText = s.title ?? s.name ?? `Torrent ${idx + 1}`;
          const seederMatch = titleText.match(/👤\s*(\d+)/);
          const sizeMatch = titleText.match(/💾\s*([^\s\n]+(?:\s*[GMK]B)?)/i);
          const magnet = `magnet:?xt=urn:btih:${s.infoHash}&dn=${encodeURIComponent(titleText.split('\n')[0] ?? 'video')}`;
          options.push({
            id: `torrentio-${s.infoHash}-${idx}`,
            name: titleText.split('\n')[0] || `Release ${idx + 1}`,
            size: sizeMatch?.[1] ?? 'Unknown',
            seeders: seederMatch ? Number(seederMatch[1]) : 0,
            magnet,
            torrentUrl: `https://itorrents.org/torrent/${s.infoHash.toUpperCase()}.torrent`,
            source: 'torrentio',
          });
        }
      }
    } catch {
      // Return empty options list cleanly when torrentio is unreachable
    }

    return reply.send({ options });
  });

  app.get('/api/demo/mp4', async (request, reply) => {
    const mirror = (request.query as { mirror?: string }).mirror ?? 'w3c-big-buck-bunny';
    const urls: Record<string, string> = {
      'w3c-big-buck-bunny': 'https://www.w3schools.com/html/mov_bbb.mp4',
      'mdn-flower': 'https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4',
      'test-videos-big-buck-bunny': 'https://test-videos.co.uk/vids/bigbuckbunny/mp4/h264/720/Big_Buck_Bunny_720_10s_1MB.mp4',
    };
    const target = urls[mirror];
    if (!target) return reply.code(400).send({ error: 'invalid_request' });
    try {
      await assertPublicUrl(new URL(target));
      const upstream = await fetchImpl(new URL(target), { headers: request.headers.range ? { Range: String(request.headers.range) } : {} });
      if (!upstream.ok && upstream.status !== 206) return reply.code(502).send({ error: 'upstream_unavailable' });
      reply.header('Content-Type', upstream.headers.get('content-type') ?? 'video/mp4');
      for (const header of ['Content-Length', 'Content-Range', 'Accept-Ranges', 'ETag', 'Last-Modified']) {
        const value = upstream.headers.get(header.toLowerCase());
        if (value) reply.header(header, value);
      }
      reply.header('Cache-Control', 'private, no-store');
      return reply.code(upstream.status).send(upstream.body);
    } catch {
      return reply.code(502).send({ error: 'upstream_unavailable' });
    }
  });

  return app;
}
