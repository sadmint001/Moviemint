import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { z } from 'zod';
import type { ApiConfig } from './types.js';

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  API_PORT: z.coerce.number().int().positive().default(8787),
  PUBLIC_API_URL: z.string().url().optional(),
  SITE_ORIGIN: z.string().url().default('http://localhost:5173'),
  PLAYBACK_SIGNING_SECRET: z.string().optional(),
  PLAYBACK_TOKEN_TTL_SECONDS: z.coerce.number().int().min(1).max(3600).default(600),
  PLAYBACK_SOURCES_FILE: z.string().default('server/config/playback.sources.example.json'),
  SUBTITLE_DIR: z.string().default('server/data/subtitles'),
  SUPABASE_URL: z.string().url().optional().default(''),
  SUPABASE_SERVICE_ROLE_KEY: z.string().optional().default(''),
  OPENSUBTITLES_API_KEY: z.string().optional().default(''),
});

export function loadConfig(env: NodeJS.ProcessEnv = process.env): ApiConfig {
  const parsed = envSchema.safeParse(env);
  if (!parsed.success) throw new Error(`Invalid API configuration: ${parsed.error.issues.map((i) => i.message).join('; ')}`);
  const value = parsed.data;
  const origin = value.SITE_ORIGIN.replace(/\/+$/, '');
  let secret = value.PLAYBACK_SIGNING_SECRET ?? '';
  if (value.NODE_ENV === 'production' && secret.length < 32) {
    throw new Error('PLAYBACK_SIGNING_SECRET must be at least 32 characters in production');
  }
  if (!secret) secret = 'moviemint-development-only-signing-secret-32';
  const publicApiUrl = (value.PUBLIC_API_URL ?? `http://127.0.0.1:${value.API_PORT}`).replace(/\/+$/, '');
  const root = path.basename(process.cwd()) === 'server' ? path.resolve('..') : path.resolve('.');
  const resolveFromRoot = (value: string) => {
    if (path.isAbsolute(value)) return value;
    if (path.basename(process.cwd()) === 'server') {
      return value.startsWith('server/') || value.startsWith('server\\')
        ? path.resolve(root, value)
        : path.resolve(process.cwd(), value);
    }
    return path.resolve(root, value);
  };
  return {
    nodeEnv: value.NODE_ENV,
    apiPort: value.API_PORT,
    publicApiUrl,
    siteOrigin: origin,
    signingSecret: secret,
    tokenTtlSeconds: value.PLAYBACK_TOKEN_TTL_SECONDS,
    playbackSourcesFile: resolveFromRoot(value.PLAYBACK_SOURCES_FILE),
    subtitleDir: resolveFromRoot(value.SUBTITLE_DIR),
    supabaseUrl: value.SUPABASE_URL ?? '',
    supabaseServiceRoleKey: value.SUPABASE_SERVICE_ROLE_KEY ?? '',
    openSubtitlesApiKey: value.OPENSUBTITLES_API_KEY ?? '',
  };
}

export function loadPlaybackSources(file: string) {
  if (!existsSync(file)) throw new Error(`Playback source config not found: ${file}`);
  const raw = JSON.parse(readFileSync(file, 'utf8')) as unknown;
  const subtitleSchema = z.object({ language: z.string().min(2).max(12), label: z.string().min(1), file: z.string().regex(/^[a-zA-Z0-9_.-]+\.vtt$/) });
  const sourceSchema = z.object({
    type: z.enum(['movie', 'tv']), id: z.number().int().positive(), season: z.number().int().positive().optional(), episode: z.number().int().positive().optional(),
    label: z.string().min(1), hlsUrl: z.string().url().optional(), mp4Url: z.string().url().optional(), subtitles: z.array(subtitleSchema).optional(),
  }).refine((s) => Boolean(s.hlsUrl || s.mp4Url), 'A playback source needs hlsUrl or mp4Url');
  const parsed = z.object({ sources: z.array(sourceSchema).min(1) }).safeParse(raw);
  if (!parsed.success) throw new Error(`Invalid playback source config: ${parsed.error.issues.map((i) => i.message).join('; ')}`);
  return parsed.data.sources;
}
