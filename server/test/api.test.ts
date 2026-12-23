import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { buildApp } from '../src/app.js';
import { createToken, verifyToken } from '../src/signing.js';
import type { ApiConfig } from '../src/types.js';

const config: ApiConfig = {
  nodeEnv: 'test',
  apiPort: 8787,
  publicApiUrl: 'http://127.0.0.1:8787',
  siteOrigin: 'http://localhost:5173',
  signingSecret: 'test-secret-that-is-at-least-32-characters',
  tokenTtlSeconds: 600,
  playbackSourcesFile: path.resolve(process.cwd(), 'config/playback.sources.example.json'),
  subtitleDir: path.resolve(process.cwd(), 'data/subtitles'),
  supabaseUrl: '',
  supabaseServiceRoleKey: '',
  openSubtitlesApiKey: '',
};

function app() { return buildApp(config, { now: () => 1_800_000_000 }); }

test('token sign and verify round trip', () => {
  const token = createToken('movie-27205-hls-0', 'hls', 600, config.signingSecret, 1_800_000_000);
  const result = verifyToken(token, config.signingSecret, 1_800_000_001);
  assert.equal(result.ok, true);
});

test('expired token rejected', () => {
  const token = createToken('movie-27205-hls-0', 'hls', 10, config.signingSecret, 1_800_000_000);
  assert.deepEqual(verifyToken(token, config.signingSecret, 1_800_000_011), { ok: false, reason: 'token_expired' });
});

test('tampered and wrong-key tokens rejected', () => {
  const token = createToken('movie-27205-hls-0', 'hls', 600, config.signingSecret, 1_800_000_000);
  assert.equal(verifyToken(`${token}x`, config.signingSecret, 1_800_000_001).ok, false);
  assert.equal(verifyToken(token, 'wrong-secret-that-is-long-enough-for-test', 1_800_000_001).ok, false);
});

test('health and playback endpoints', async () => {
  const server = app();
  const health = await server.inject('/api/health');
  assert.equal(health.statusCode, 200);
  assert.equal(health.json().service, 'moviemint-api');

  const playback = await server.inject('/api/playback?type=movie&id=27205');
  assert.equal(playback.statusCode, 200);
  assert.ok(playback.json().sources.length >= 1);

  const bad = await server.inject('/api/playback?type=tv&id=0');
  assert.equal(bad.statusCode, 400);

  const missing = await server.inject('/api/playback?type=movie&id=999999');
  assert.equal(missing.statusCode, 404);
  await server.close();
});

test('stream redirects to a valid signed play URL', async () => {
  const server = app();
  const response = await server.inject('/api/stream?type=movie&id=27205');
  assert.equal(response.statusCode, 302);
  const location = response.headers.location as string;
  assert.match(location, /^http:\/\/127\.0\.0\.1:8787\/api\/play\//);
  await server.close();
});

test('m3u8 proxy rejects disallowed hosts and protocols', async () => {
  const server = app();
  for (const url of ['http://example.com/master.m3u8', 'https://127.0.0.1/master.m3u8', 'https://private.example/master.m3u8']) {
    const response = await server.inject(`/api/m3u8-proxy?url=${encodeURIComponent(url)}`);
    assert.equal(response.statusCode, 400);
  }
  await server.close();
});

test('subtitles search and fixture route', async () => {
  const server = app();
  const search = await server.inject('/api/subtitles/search?type=movie&id=27205&languages=en');
  assert.equal(search.statusCode, 200);
  const tracks = search.json().tracks as Array<{ id: string; url: string }>;
  assert.ok(tracks.length >= 1);
  const id = tracks[0].id;
  const subtitle = await server.inject(`/api/subtitles/${id}.vtt`);
  assert.equal(subtitle.statusCode, 200);
  assert.match(subtitle.headers['content-type'] as string, /text\/vtt/);
  await server.close();
});
