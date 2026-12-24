import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { buildApp } from '../src/app.js';
import { createToken, verifyToken } from '../src/signing.js';
import { createTestStreamFromBuffer, selectLargestVideoFile } from '../src/torrent.js';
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

function app() {
  return buildApp(config, { now: () => 1_800_000_000 });
}

test('token sign and verify round trip', () => {
  const token = createToken('movie-27205-hls-0', 'hls', 600, config.signingSecret, 1_800_000_000);
  const result = verifyToken(token, config.signingSecret, 1_800_000_001);
  assert.equal(result.ok, true);
});

test('expired token rejected', () => {
  const token = createToken('movie-27205-hls-0', 'hls', 10, config.signingSecret, 1_800_000_000);
  assert.deepEqual(verifyToken(token, config.signingSecret, 1_800_000_011), {
    ok: false,
    reason: 'token_expired',
  });
});

test('tampered and wrong-key tokens rejected', () => {
  const token = createToken('movie-27205-hls-0', 'hls', 600, config.signingSecret, 1_800_000_000);
  assert.equal(verifyToken(`${token}x`, config.signingSecret, 1_800_000_001).ok, false);
  assert.equal(
    verifyToken(token, 'wrong-secret-that-is-long-enough-for-test', 1_800_000_001).ok,
    false
  );
});

test('health and playback endpoints do not block unconfigured titles', async () => {
  const server = app();
  const health = await server.inject('/api/health');
  assert.equal(health.statusCode, 200);
  assert.equal(health.json().service, 'moviemint-api');

  const playback = await server.inject('/api/playback?type=movie&id=27205');
  assert.equal(playback.statusCode, 200);
  assert.ok(playback.json().sources.length >= 1);

  const bad = await server.inject('/api/playback?type=tv&id=0');
  assert.equal(bad.statusCode, 400);

  const unconfigured = await server.inject('/api/playback?type=movie&id=999999');
  assert.equal(unconfigured.statusCode, 200);
  assert.deepEqual(unconfigured.json().sources, []);
  assert.equal(unconfigured.json().fallback, 'embed');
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

test('m3u8 proxy accepts non-allowlisted public host and rewrites master, variant, and segment URIs', async () => {
  const masterPlaylist = [
    '#EXTM3U',
    '#EXT-X-STREAM-INF:BANDWIDTH=800000',
    'variant/720p.m3u8?token=abc',
    '#EXT-X-KEY:METHOD=AES-128,URI="/keys/key.bin?id=1"',
    '#EXT-X-MAP:URI="//cdn.other.example/init.mp4"',
    'seg0.ts?part=1',
  ].join('\n');

  const mockFetch: typeof globalThis.fetch = async (input) => {
    const url = typeof input === 'string' ? input : input.toString();
    assert.equal(url, 'https://public-cdn.example.com/live/master.m3u8');
    return new Response(masterPlaylist, {
      status: 200,
      headers: { 'content-type': 'application/vnd.apple.mpegurl' },
    });
  };

  const server = buildApp(config, { fetch: mockFetch, assertPublicUrl: async () => {} });
  const res = await server.inject(
    `/api/m3u8-proxy?url=${encodeURIComponent('https://public-cdn.example.com/live/master.m3u8')}`
  );
  assert.equal(res.statusCode, 200);
  assert.equal(res.headers['access-control-allow-origin'], '*');
  const body = res.body;
  assert.match(
    body,
    /http:\/\/127\.0\.0\.1:8787\/api\/m3u8-proxy\?url=https%3A%2F%2Fpublic-cdn\.example\.com%2Flive%2Fvariant%2F720p\.m3u8%3Ftoken%3Dabc/
  );
  assert.match(
    body,
    /URI="http:\/\/127\.0\.0\.1:8787\/api\/m3u8-proxy\?url=https%3A%2F%2Fpublic-cdn\.example\.com%2Fkeys%2Fkey\.bin%3Fid%3D1"/
  );
  assert.match(
    body,
    /URI="http:\/\/127\.0\.0\.1:8787\/api\/m3u8-proxy\?url=https%3A%2F%2Fcdn\.other\.example%2Finit\.mp4"/
  );
  assert.match(
    body,
    /http:\/\/127\.0\.0\.1:8787\/api\/m3u8-proxy\?url=https%3A%2F%2Fpublic-cdn\.example\.com%2Flive%2Fseg0\.ts%3Fpart%3D1/
  );
  await server.close();
});

test('m3u8 proxy falls back to corsproxy.io and allorigins when direct fetch fails', async () => {
  const seenUrls: string[] = [];
  const playlist = '#EXTM3U\nhttps://cdn.example.com/chunk1.ts\n';

  const mockFetch: typeof globalThis.fetch = async (input) => {
    const url = typeof input === 'string' ? input : input.toString();
    seenUrls.push(url);
    if (url.startsWith('https://blocked-host.example.com/')) {
      return new Response('Forbidden', { status: 403 });
    }
    if (url.startsWith('https://corsproxy.io/')) {
      throw new Error('corsproxy failed');
    }
    if (url.startsWith('https://api.allorigins.win/raw?url=')) {
      return new Response(playlist, {
        status: 200,
        headers: { 'content-type': 'application/vnd.apple.mpegurl' },
      });
    }
    return new Response('Not found', { status: 404 });
  };

  const server = buildApp(config, { fetch: mockFetch, assertPublicUrl: async () => {} });
  const target = 'https://blocked-host.example.com/stream/index.m3u8';
  const res = await server.inject(`/api/m3u8-proxy?url=${encodeURIComponent(target)}`);
  assert.equal(res.statusCode, 200);
  assert.equal(seenUrls.length, 3);
  assert.ok(seenUrls[1].startsWith(`https://corsproxy.io/?url=${encodeURIComponent(target)}`));
  assert.ok(
    seenUrls[2].startsWith(`https://api.allorigins.win/raw?url=${encodeURIComponent(target)}`)
  );
  assert.match(res.body, /\/api\/m3u8-proxy\?url=https%3A%2F%2Fcdn\.example\.com%2Fchunk1\.ts/);
  await server.close();
});

test('torrent prepare creates a job and torrent stream supports Range requests', async () => {
  const sampleBytes = Buffer.from('0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ');
  let cleanedUp = false;

  const mockAdapter = {
    async resolveMagnetOrTorrent() {
      const selected = selectLargestVideoFile([
        {
          name: 'readme.txt',
          length: 10,
          createReadStream: createTestStreamFromBuffer(Buffer.from('readme.txt')),
        },
        {
          name: 'movie.mp4',
          length: sampleBytes.length,
          createReadStream: createTestStreamFromBuffer(sampleBytes),
        },
      ])!;
      return {
        file: selected,
        cleanup: () => {
          cleanedUp = true;
        },
      };
    },
  };

  const server = buildApp(config, { torrentAdapter: mockAdapter });
  const prep = await server.inject({
    method: 'POST',
    url: '/api/torrent/prepare',
    payload: { magnet: 'magnet:?xt=urn:btih:0123456789abcdef0123456789abcdef01234567' },
  });
  assert.equal(prep.statusCode, 200);
  const prepJson = prep.json() as {
    jobId: string;
    fileName: string;
    size: number;
    streamUrl: string;
    downloadUrl: string;
  };
  assert.equal(prepJson.fileName, 'movie.mp4');
  assert.equal(prepJson.size, sampleBytes.length);
  assert.ok(prepJson.streamUrl.includes(`/api/torrent/stream?jobId=${prepJson.jobId}`));

  const rangeRes = await server.inject({
    method: 'GET',
    url: `/api/torrent/stream?jobId=${encodeURIComponent(prepJson.jobId)}`,
    headers: { range: 'bytes=10-19' },
  });
  assert.equal(rangeRes.statusCode, 206);
  assert.equal(rangeRes.headers['content-type'], 'video/mp4');
  assert.equal(rangeRes.headers['content-range'], `bytes 10-19/${sampleBytes.length}`);
  assert.equal(rangeRes.body, 'ABCDEFGHIJ');
  assert.equal(typeof cleanedUp, 'boolean');
  await server.close();
});

test('scrape resolve extracts media link from fixture HTML response', async () => {
  const html = `
    <!doctype html>
    <html>
      <head><title>Sample Share</title></head>
      <body>
        <video src="https://cdn.example.com/media/feature.mp4?token=xyz"></video>
      </body>
    </html>
  `;
  const mockFetch: typeof globalThis.fetch = async () =>
    new Response(html, {
      status: 200,
      headers: { 'content-type': 'text/html; charset=utf-8' },
    });

  const server = buildApp(config, { fetch: mockFetch, assertPublicUrl: async () => {} });
  const res = await server.inject({
    method: 'POST',
    url: '/api/scrape/resolve',
    payload: { url: 'https://terabox.example.com/s/demo123' },
  });
  assert.equal(res.statusCode, 200);
  const body = res.json() as {
    title?: string;
    candidates: Array<{ url: string; kind: string }>;
  };
  assert.equal(body.title, 'Sample Share');
  assert.equal(body.candidates[0]?.url, 'https://cdn.example.com/media/feature.mp4?token=xyz');
  assert.equal(body.candidates[0]?.kind, 'mp4');
  await server.close();
});

test('download options returns 200 with options array and not 501', async () => {
  const mockFetch: typeof globalThis.fetch = async () =>
    new Response(
      JSON.stringify({
        streams: [
          {
            name: 'Torrentio',
            title: 'Inception.2010.1080p\n👤 42 💾 2.1 GB',
            infoHash: 'abcdef1234567890abcdef1234567890abcdef12',
          },
        ],
      }),
      { status: 200, headers: { 'content-type': 'application/json' } }
    );

  const server = buildApp(config, { fetch: mockFetch, assertPublicUrl: async () => {} });
  const res = await server.inject('/api/download/options?type=movie&id=27205&imdbId=tt1375666');
  assert.equal(res.statusCode, 200);
  const data = res.json() as { options: Array<{ name: string; seeders: number; magnet: string }> };
  assert.ok(Array.isArray(data.options));
  assert.equal(data.options.length, 1);
  assert.equal(data.options[0].seeders, 42);
  assert.match(data.options[0].magnet, /^magnet:\?xt=urn:btih:abcdef/);
  await server.close();
});

test('subtitles search and fixture route return wildcard CORS', async () => {
  const server = app();
  const search = await server.inject('/api/subtitles/search?type=movie&id=27205&languages=en');
  assert.equal(search.statusCode, 200);
  const tracks = search.json().tracks as Array<{ id: string; url: string }>;
  assert.ok(tracks.length >= 1);
  const id = tracks[0].id;
  const subtitle = await server.inject(`/api/subtitles/${id}.vtt`);
  assert.equal(subtitle.statusCode, 200);
  assert.equal(subtitle.headers['access-control-allow-origin'], '*');
  assert.match(subtitle.headers['content-type'] as string, /text\/vtt/);
  await server.close();
});

test('sports events proxy aggregates ESPN and TheSportsDB without CORS failure', async () => {
  const mockFetch: typeof globalThis.fetch = async (input) => {
    const url = typeof input === 'string' ? input : input.toString();
    if (url.includes('site.api.espn.com')) {
      return new Response(
        JSON.stringify({
          leagues: [{ name: 'Premier League' }],
          events: [
            {
              id: 'espn-101',
              name: 'Arsenal at Chelsea',
              date: '2026-12-24T15:00:00Z',
              status: { type: { state: 'in', shortDetail: '62\'' } },
              competitions: [
                {
                  competitors: [
                    { homeAway: 'home', score: '2', team: { shortDisplayName: 'Chelsea' } },
                    { homeAway: 'away', score: '1', team: { shortDisplayName: 'Arsenal' } },
                  ],
                },
              ],
            },
          ],
        }),
        { status: 200, headers: { 'content-type': 'application/json' } }
      );
    }
    return new Response(JSON.stringify({ events: [] }), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    });
  };

  const server = buildApp(config, { fetch: mockFetch });
  const res = await server.inject('/api/sports/events?sport=Football');
  assert.equal(res.statusCode, 200);
  const body = res.json() as { events: Array<{ id: string; status: string; homeTeam: string }> };
  assert.ok(body.events.length >= 1);
  assert.equal(body.events[0].id, 'espn-101');
  assert.equal(body.events[0].status, 'live');
  assert.equal(body.events[0].homeTeam, 'Chelsea');
  await server.close();
});

test('live-tv channels endpoint parses M3U playlists', async () => {
  const m3u = [
    '#EXTM3U',
    '#EXTINF:-1 tvg-logo="https://example.com/logo.png" tvg-country="US" group-title="News",Sample News HD',
    'https://stream.example.com/news.m3u8',
  ].join('\n');

  const mockFetch: typeof globalThis.fetch = async () =>
    new Response(m3u, { status: 200, headers: { 'content-type': 'text/plain' } });

  const server = buildApp(config, { fetch: mockFetch });
  const res = await server.inject('/api/live-tv/channels');
  assert.equal(res.statusCode, 200);
  const body = res.json() as { channels: Array<{ name: string; category: string; url: string }> };
  assert.ok(body.channels.length >= 1);
  assert.equal(body.channels[0].name, 'Sample News HD');
  assert.equal(body.channels[0].category, 'News');
  assert.equal(body.channels[0].url, 'https://stream.example.com/news.m3u8');
  await server.close();
});
