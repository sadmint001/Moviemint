import Fastify, { type FastifyInstance } from 'fastify';
import cors from '@fastify/cors';
import helmet from '@fastify/helmet';
import rateLimit from '@fastify/rate-limit';
import { randomUUID } from 'node:crypto';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import path from 'node:path';
import { z } from 'zod';
import { loadPlaybackSources } from './config.js';
import { assertPublicUrl, isPrivateAddress } from './security.js';
import { createToken, verifyToken } from './signing.js';
import type { ApiConfig, PlaybackSourceConfig } from './types.js';

export interface ApiDependencies {
  now?: () => number;
  fetch?: typeof globalThis.fetch;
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
    if (resolved.length === 0) return reply.code(404).send({ error: 'no_licensed_source' });
    return reply.send({ sources: resolved.map(withSignedUrl), expiresAt: now() + config.tokenTtlSeconds });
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
    try { mediaUrl = new URL(raw); } catch { return reply.code(400).send({ error: 'invalid_request' }); }
    if (mediaUrl.protocol !== 'https:') return reply.code(400).send({ error: 'invalid_request', details: [{ message: 'Only HTTPS hosts are allowed' }] });
    const allowedHosts = new Set(['test-streams.mux.dev', 'commondatastorage.googleapis.com']);
    if (!allowedHosts.has(mediaUrl.hostname)) return reply.code(400).send({ error: 'invalid_request', details: [{ message: 'Host is not allowlisted' }] });
    await assertPublicUrl(mediaUrl).catch(() => undefined);
    try {
      const upstream = await fetchImpl(mediaUrl, { headers: request.headers.range ? { Range: String(request.headers.range) } : {} });
      if (!upstream.ok && upstream.status !== 206) return reply.code(502).send({ error: 'upstream_unavailable' });
      const contentType = upstream.headers.get('content-type') ?? '';
      if (!/mpegurl|text\/plain|octet-stream/i.test(contentType) && !mediaUrl.pathname.endsWith('.m3u8')) {
        return reply.code(502).send({ error: 'upstream_unavailable' });
      }
      const text = await upstream.text();
      const base = mediaUrl;
      const rewritten = text.split(/\r?\n/).map((line) => {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith('#')) {
          return line.replace(/URI="([^"]+)"/g, (_match, uri: string) => {
            const absolute = new URL(uri, base).toString();
            return `URI="${config.publicApiUrl}/api/m3u8-proxy?url=${encodeURIComponent(absolute)}"`;
          });
        }
        const absolute = new URL(trimmed, base).toString();
        return `${config.publicApiUrl}/api/m3u8-proxy?url=${encodeURIComponent(absolute)}`;
      }).join('\n');
      reply.header('Content-Type', 'application/vnd.apple.mpegurl; charset=utf-8');
      reply.header('Cache-Control', 'private, max-age=60');
      return reply.send(rewritten);
    } catch { return reply.code(502).send({ error: 'upstream_unavailable' }); }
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
      reply.header('Access-Control-Allow-Origin', config.siteOrigin);
      reply.header('Cache-Control', 'private, max-age=300');
      return reply.send(content);
    } catch { return reply.code(404).send({ error: 'subtitle_not_found' }); }
  });

  app.get('/api/download/options', async (_request, reply) => reply.code(501).send({ error: 'not_implemented', message: 'Licensed downloads are not configured' }));

  return app;
}
