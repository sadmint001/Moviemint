# MovieMint / Aura API Architecture

> See `docs/AURA_ARCHITECTURE.md` for the full Aura metadata/stream split, embed rotation, `embedGuard`, torrent/scrape endpoints, M3U8 proxy fallbacks, and MovieMint legal-only contrast.

## Endpoints

- `GET /api/health` — service status and source/supabase configuration flags.
- `GET /api/playback?type=movie|tv&id=<positive>&season=<positive>&episode=<positive>` — returns signed owned playback sources when configured, or `{ sources: [], fallback: 'embed', expiresAt }` when unconfigured.
- `GET /api/stream` — 302 redirect to the default signed owned source.
- `GET /api/play/:token` — verifies and streams a configured origin through the API.
- `GET /api/m3u8-proxy?url=<http|https url>` — proxies arbitrary public HLS playlists and media segments with playlist URI rewriting and `corsproxy.io` / `allorigins` fallbacks.
- `POST /api/torrent/prepare` — resolves a magnet, torrent URL, info hash, TeraBox URL, or scrape URL into a streamable job.
- `GET /api/torrent/stream?jobId=<id>` — streams the prepared file with HTTP `Range` support.
- `POST /api/scrape/resolve` — fetches a page, follows redirects, and extracts direct media/download links.
- `GET /api/download/options` — queries Torrentio-style index results and returns `{ options: [...] }`.
- `GET /api/subtitles/search` + `GET /api/subtitles/:id.vtt` — WebVTT tracks with `Access-Control-Allow-Origin: *`.

The browser may contain TMDB and Supabase publishable configuration only. Playback origins,
signing secrets, Supabase service-role keys, and provider credentials stay in the owned API.
The API resolves sources only from a server-side allowlisted config; it never accepts arbitrary
media URLs from the SPA.

## Development

```powershell
npm install
npm run dev       # SPA on 127.0.0.1:5173
npm run dev:api   # owned API on 127.0.0.1:8787
npm run test:api
npm run build
npm run build:api
```

## Endpoints

- `GET /api/health` — service status and source/supabase configuration flags.
- `GET /api/playback?type=movie|tv&id=<positive>&season=<positive>&episode=<positive>` — returns signed playback sources and `expiresAt`.
- `GET /api/stream?type=movie|tv&id=<positive>[&season=<positive>&episode=<positive>]` — backward-compatible 302 redirect to the default signed source.
- `GET /api/play/:token` — verifies and streams an allowlisted configured origin through the API.
- `GET /api/m3u8-proxy?url=<allowlisted https url>` — rewrites HLS playlists and rewrites media URIs only for allowlisted public hosts.
- `GET /api/subtitles/search?type=&id=[&season=&episode=&languages=]` — local/optional upstream subtitle tracks.
- `GET /api/subtitles/:id.vtt` — same-origin validated WebVTT track.
- `GET /api/download/options` — licensed-provider-only stub; returns `501` until a provider is configured.

## Errors

JSON errors use stable `error` values: `invalid_request`, `no_licensed_source`,
`invalid_token`, `token_expired`, `subtitle_not_found`, `upstream_unavailable`, and
`not_implemented`. Invalid playback params use `400`; missing content uses `404`; tampered or
expired tokens use `403`; upstream failures use `502`.

## Signed playback token

Payload: `{ v: 1, src: "<source key>", exp: <unix>, nbf: <unix>, typ: "hls" | "mp4" }`.
The payload is base64url JSON with an HMAC-SHA256 signature over the encoded payload. Tokens
default to 600 seconds and are capped at 3600 seconds. Verification uses constant-time signature
comparison. The origin is hidden behind `/api/play/:token` and the token can only resolve a
server-configured source key.

## SSRF and proxy rules

The proxy accepts HTTPS only. Configured or proxied hosts must resolve to public addresses;
private, loopback, link-local, multicast, and IPv4-mapped private ranges are rejected. Host
allowlists are explicit. Playlist-relative segment and variant URIs are rewritten back through
`/api/m3u8-proxy`. Range requests are forwarded and media headers are passed through.

## Source config

Copy `server/config/playback.sources.example.json` to
`server/config/playback.sources.json` for deployment. Set `PLAYBACK_SOURCES_FILE` to another
path if needed. The JSON may contain server-controlled `hlsUrl`, `mp4Url`, and local subtitle
entries only. Arbitrary client URLs are never accepted.

## Server environment

- `API_PORT` / `PUBLIC_API_URL` / `SITE_ORIGIN`
- `PLAYBACK_SIGNING_SECRET` — 32+ characters in production
- `PLAYBACK_TOKEN_TTL_SECONDS`
- `PLAYBACK_SOURCES_FILE` / `SUBTITLE_DIR`
- `OPENSUBTITLES_API_KEY` — optional, never sent to the browser
- `SUPABASE_URL` / `SUPABASE_SERVICE_ROLE_KEY` — future server trusted operations only

Never add private credentials to `VITE_*` variables or browser source.

## Deferred

`/api/download/options` is an allowlist/licensed-provider stub only. Music, TMDB proxying,
upload presigning, live TV, sports, and watch-party APIs remain deferred and must be server-side
with explicit security review before implementation.
