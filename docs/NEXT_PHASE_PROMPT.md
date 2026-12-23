# Phase 2A prompt — Owned Playback API, Signed Streams, Subtitles & Schema Hardening

You are continuing work on **MovieMint** at `C:\Users\sss\Desktop\MovieMint`.

MovieMint is a clean-room, Netflix-style discovery and playback SPA: React 19, TypeScript,
Vite 8 (Rolldown), Tailwind CSS 4, React Router 7, hls.js 1.7, optional Supabase, with a
zero-config demo mode (bundled catalog of 24 titles + public Blender/Google sample streams).
It is a legal, owned rebuild inspired by an REA study of `auramovies.top`; it is **not** a clone
of that site's backend or of its illegal playback/download sources.

---

## 0. Read these first (in this order)

1. `README.md`, `docs/PLAN.md` (sections 2, 7, 8), `docs/REA_STATUS.md` (gap analysis + REA summary)
2. `src/lib/env.ts`, `src/lib/playerSources.ts`, `src/lib/catalog.ts`, `src/types.ts`
3. `src/pages/WatchPage.tsx`, `src/pages/TitlePage.tsx`, `src/components/player/VideoPlayer.tsx`
4. `supabase/schema.sql`
5. For context only (feature checklist, never copy code or keys from it):
   `C:\Users\sss\AppData\Local\Temp\opencode\aura\report1.txt` (REA inventory of the reference)

Check installed versions in `package.json`/`package-lock.json` before using APIs; do not
upgrade React/Vite/Tailwind majors.

---

## 1. Confirmed state of the project (do not redo this work)

- **Working and verified today:** `npm run typecheck` and `npm run build` pass. 13 routes (index + 11 pages + 404):
  `/`, `/movies`, `/series`, `/browse`, `/search`, `/view/:type/:id`, `/watch/:type/:id`,
  `/my-list`, `/login`, `/signup`, `/profile`, `/admin`, `*`.
- **Catalog:** TMDB live branch behind `VITE_TMDB_API_KEY`, demo branch otherwise; home, browse
  (type/genre/sort/load-more), debounced search, title details (cast, seasons/episodes, trailer,
  similar), all working.
- **Auth/watchlist/progress:** Supabase email+password when configured, otherwise local demo
  accounts; admin is a UI gate by email (`@moviemint.local` or `VITE_ADMIN_EMAIL`); watchlist in
  Supabase or localStorage; progress/continue-watching in localStorage.
- **Player (`VideoPlayer.tsx`):** hls.js with worker + one media-error recovery, source
  selector + auto-failover, speed 0.75–2×, volume, fullscreen, keyboard shortcuts, buffered bar,
  resume, next-episode panel, sandboxed `embed` kind. **No captions, no quality levels, no
  audio tracks, no PiP.**
- **Admin:** one local-analytics screen (event breakdown, recent events, top titles, export
  JSON, clear, env setup status).
- **No backend exists.** `playerSources.ts` offers `${VITE_API_URL}/api/stream?type=&id=[&season=&episode=]`
  as the first source when `VITE_API_URL` is set, and `docs/ARCHITECTURE.md` is referenced by
  the code/docs but **does not exist**.
- **Schema:** `supabase/schema.sql` has the 11 tables seen in the REA (profiles, watchlist,
  analytics_events, notifications, contact_messages, live_tv_cache, sports_football_cache,
  custom_content, watch_parties, watch_party_participants, watch_party_messages) but no RPCs,
  and some shapes/security issues (see Milestone 4).
- **Not present (later phases, do not build now):** Live TV, Sports, Music, Notifications UI,
  Watch Parties, Stats/Upcoming/Person/Categories pages, static pages, AI mood search, admin
  analytics RPCs/dashboards.
- No test runner and no git repository yet. `hls` chunk (~578 kB) triggers a Vite chunk warning.

**REA tells us where the reference puts its trust boundary:** its browser bundle calls its own API
for `/api/stream`, `/api/m3u8-proxy`, `/api/subtitles/search`, `/api/download/options`,
`/api/uploads/presign` and `/api/music/*`. MovieMint has none of that yet. That API is what this
phase builds.

---

## 2. Hard rules

- **Clean-room.** Build from the contracts below; do not fetch `auramovies.top` or its assets
  and do not paste reference bundle code.
- **Never implement or wire up:** third-party pirated embeds (vidlink, vidsrc, embedmaster),
  iframe sandbox/ad stripping (`embedGuard`-style behaviour), torrent/TeraBox/"scrape resolve"
  download flows, or any hardcoded third-party key found in the reference bundle. Downloaded
  files may only ever come from an allowlisted, licensed, configured provider; when none is
  configured return `501` with a clear message.
- **No secrets in the browser.** Only `VITE_*` values that are safe to publish may exist in
  `src/`. Server secrets live in server-only env vars (`SUPABASE_SERVICE_ROLE_KEY`,
  `PLAYBACK_SIGNING_SECRET`, `OPENSUBTITLES_API_KEY`, provider keys) and must never appear in
  `dist/` or in `import.meta.env`.
- **Demo mode must keep working with zero configuration** (no env, no API running): every page
  must still render and play the sample streams exactly as today.
- **Do not take arbitrary URLs from the client** for streaming or proxying. `/api/stream` takes
  `type/id/season/episode` only; `/api/m3u8-proxy` only accepts allowlisted hosts and must be
  SSRF-safe.
- Do not break `npm run typecheck`, `npm run build`, `npm run dev`, `npm run preview`, existing
  routes, the current design language, or accessibility basics (labels, focus, keyboard,
  `aria-*`).
- Do not commit, push, or deploy anything. Do not add analytics/telemetry to third parties.
- If a real credential or licensed media is unavailable, use fixtures/public sample streams and
  say so in your report; do not fake a licensed integration.

---

## 3. Build scope (in order; finish Milestones 1–3 end-to-end before Milestone 4)

### Milestone 1 — Contract + owned API foundation

1. Write **`docs/ARCHITECTURE.md`** with the full contract: endpoints, query/body types, JSON
   shapes, status codes, error codes, token format/TTL, source-config schema, env vars, CORS,
   SSRF rules, and a "deferred / not implemented" section (`/api/download/options` licensed
   stub, `/api/music/*`, TMDB proxy).
2. Create a **`server/`** npm workspace (so root `npm install` installs everything, and root
   `npm run typecheck` checks both app and server). Node 22 is installed. Use TypeScript +
   Fastify 5 (preferred, because `app.inject()` makes tests simple) with `zod` validation,
   `@fastify/cors`, `@fastify/rate-limit`, `@fastify/helmet`; `tsx` for dev and tests
   (`node --test --import tsx` or `tsx --test`). Keep dependencies minimal.
   Root scripts to add: `dev:api`, `test:api`, `typecheck:api` (or fold into `typecheck`), and
   keep `dev`, `build`, `preview` working as today. `npm run build` must stay the SPA build; add
   `build:api` if useful.
3. `buildApp(config, deps)` factory exported for tests; `server/src/index.ts` only boots it.
   Config is parsed/validated at startup (typed, fail fast with a readable message for missing
   production-required values). Load server env from root `.env` (existing `.env.example` is
   the template) — remember Vite also reads root `.env`, so server-only names must not begin
   with `VITE_`.
4. `GET /api/health` → `{ ok: true, service: "moviemint-api", playbackSources: <count>, supabase: boolean }`.
   CORS: allow `SITE_ORIGIN` (default `http://localhost:5173`) only; allow `GET, POST, OPTIONS`;
   allow `Range`, `Content-Type`, `Authorization` request headers; expose `Content-Range`,
   `Accept-Ranges`, `Content-Length`.
5. Create `server/config/playback.sources.example.json` with 2–3 entries mapped to a **public
   sample stream** (e.g. the same Mux/Blender samples already used in `playerSources.ts`) so the
   signed path is exercisable without licensed content. Real deployments copy it to
   `server/config/playback.sources.json` (git-ignored) or set `PLAYBACK_SOURCES_FILE`.
6. Update `.env.example` with a clearly separated server section (names in §5 below) and add
   the server config files to `.gitignore`.

### Milestone 2 — Signed playback

**Source resolution.** A playback source config is JSON:

```json
{
  "sources": [
    {
      "type": "movie",
      "id": 12345,
      "label": "MovieMint Direct",
      "hlsUrl": "https://cdn.example.com/title/master.m3u8",
      "mp4Url": "https://cdn.example.com/title/file.mp4",
      "subtitles": [{ "language": "en", "label": "English", "file": "movie-12345.en.vtt" }]
    }
  ]
}
```

For series, entries also carry `"season"` and `"episode"`. HLS is preferred over MP4. The config
is the only place arbitrary media URLs may come from. `GET /api/playback?type=movie|tv&id=<int>[&season=<int>&episode=<int>]`:

- `200 { sources: PlaybackSource[], expiresAt }` where each source uses the **existing**
  `PlaybackSource` shape (`id`, `label`, `kind: 'hls' | 'mp4'`, `url`, `quality?`, `note?`) and
  `url` is a signed URL (below).
- `400 { error: "invalid_request", details }` for bad/missing params (e.g. `season/episode`
  required for `tv`; `id` must be a positive integer).
- `404 { error: "no_licensed_source" }` when the config has no entry.
- `GET /api/stream?type=&id=&season=&episode=` stays as a **302 redirect** to the default signed
  source URL (backwards compatible with the current `playerSources.ts`); `404` JSON if none.

**Signing.** HMAC-SHA256 (Node `crypto`, `timingSafeEqual`) over a base64url JSON payload
`{ v: 1, src: "<source key>", exp: <unix seconds>, nbf: <unix seconds>, typ: "hls" | "mp4" }`
using `PLAYBACK_SIGNING_SECRET` (require ≥ 32 chars; fail startup in production if missing).
Default TTL `PLAYBACK_TOKEN_TTL_SECONDS=600`, max 3600. Signed URL options:

- If the configured media is directly reachable, append `exp` + `sig` query params to the
  configured URL; **or**
- Serve through `GET /api/play/:token` which verifies signature/expiry and streams the
  configured media (following redirects only to allowed hosts; forwarding `Range`; passing
  through `Content-Type`, `Content-Length`, `Content-Range`, `Accept-Ranges`; no caching of
  media on disk).
  Pick one and document it; the second is preferred because it lets the token be revoked and
  keeps the underlying origin hidden. Either way: tampered → `403 { error: "invalid_token" }`,
  expired → `403 { error: "token_expired" }`, wrong thing → never an open redirect.
- Token issuance is stateless and deterministic (same source + same second may reuse).
  Never accept a URL from `type/id` lookups against user input.

Add structured request logging (method, path, status, duration, request id) — never log tokens,
auth headers, or secrets.

### Milestone 3 — Subtitles + player parity

**Server:**

- `GET /api/subtitles/search?type=&id=&season=&episode=&title=&year=&languages=` →
  `200 { tracks: [{ id, label, language, source: "local" | "opensubtitles", url }] }`.
  `url` is always same-origin `${PUBLIC_API_URL or request origin}/api/subtitles/<id>.vtt`.
  - **Local provider** (always on): reads WebVTT files from `SUBTITLE_DIR` (default
    `server/data/subtitles`) named `{type}-{id}[-s{season}e{episode}].{lang}.vtt`, plus any
    entries listed inline in the matching playback source's `subtitles[]`.
  - **OpenSubtitles adapter** (optional): only if `OPENSUBTITLES_API_KEY` is configured
    server-side; convert SRT → WebVTT; cache results in memory (short TTL) and never expose the
    key. If unconfigured or the upstream fails, silently return local tracks only.
- `GET /api/subtitles/:id.vtt` → `200 text/vtt; charset=utf-8`, `Access-Control-Allow-Origin`
  for the SPA origin, `Cache-Control: private, max-age=300`; `404` for unknown ids. Track ids
  must be server-issued/validated (`/^[a-z0-9-]{1,80}$/i`); no path traversal.
- Ship two small public-domain/sample `.vtt` fixtures (one English, one more language) in
  `server/data/subtitles/` mapped to a sample playback source, so captions can be demoed.

**Client:**

- `src/lib/playerSources.ts`: add `fetchPlaybackSources(type, id, season, episode)` that calls
  `${env.apiUrl}/api/playback?...` with a ~3 s `AbortController` timeout, validates the
  response with a narrow runtime guard, and returns `PlaybackSource[] | null`. Refactor the
  existing sample list into `getDemoSources()`. Keep the existing sync helper available for
  demo mode.
- `src/pages/WatchPage.tsx`: when `hasBackend()`, load remote sources alongside the title;
  if the API fails or returns `no_licensed_source`, fall back to demo sources and show a small
  non-blocking notice/badge; never block the page on the API. API sources come first, demo
  mirrors remain as lower-priority fallbacks. (Optionally warm the API sources on `TitlePage`
  hover/focus — only if cheap; a simple in-memory cache is fine.)
- `src/types.ts`: add `SubtitleTrack { id: string; label: string; language: string; source: string; url: string }`.
- `src/components/player/VideoPlayer.tsx`:
  - **Captions:** settings → Captions: Off + each track; render native `<track kind="captions">`
    (set `crossOrigin="anonymous"` on the `<video>` when tracks are attached so CORS works),
    switch/remove tracks cleanly, style cues via `::cue` with sizes `sm | md | lg`; persist
    `moviemint:captions-enabled`, `moviemint:captions-lang`, `moviemint:captions-size` in
    localStorage; show "No captions available" when there are none; show a short recoverable
    error toast/inline message if a `.vtt` fails to load. Fetch subtitle tracks for the current
    title on mount (or receive them via a prop from `WatchPage`) — do not refetch on every
    render. Keep captions working for both HLS and MP4 demo sources.
  - **Quality:** from hls.js `MANIFEST_PARSED`, expose `Auto` + detected levels (heights, e.g.
    `1080p`) in the settings menu (only when > 1 level); set `hls.currentLevel` (use `-1` for
    Auto) and reflect the active level from `LEVEL_SWITCHED`. Hide for native Safari HLS and MP4.
  - Do not regress source failover, keyboard shortcuts, resume, or fullscreen. Keep the
    `embed` kind sandboxed and off by default.
- Visual design must match the existing mint-on-ink player chrome (settings menu, small
  uppercase section labels, `text-fog-*` tokens). Keep all controls keyboard reachable with
  visible focus.

### Milestone 4 — Supabase schema hardening (do not skip)

Edit `supabase/schema.sql` so it is **idempotent** (e.g. `drop policy if exists …; create policy …`,
`create or replace function`, guarded trigger creation) and fix at least:

1. **Privilege escalation:** the `profiles` owner-update policy currently lets a user set
   `is_admin = true` on their own row. Prevent updates to `is_admin` by non-admins (revoke
   column privilege / trigger that preserves `is_admin` unless the caller is already admin or
   the change comes from a service-role context). Verify the new-user trigger still works.
2. Add `public.is_admin()` helper (`security definer`, `stable`, fixed `search_path`) and use
   it in admin-only policies/functions.
3. **Watch parties:** remove `with check (true)` anon inserts on `watch_party_participants` and
   `watch_party_messages`. Authenticated users may only insert rows with their own `user_id`;
   guest inserts require a non-null `guest_key`/`guest_name`; add length constraints
   (`message` 1–500 chars, names ≤ 60). Keep public read for active parties only (or document
   the choice).
4. **analytics_events / contact_messages:** keep anonymous insert possible but add sane
   constraints (event_name ≤ 64 chars, `pg_column_size(properties) < 4096`, message/name/email
   length checks). Add admin-only select/update/delete policies for `contact_messages`.
5. **custom_content / caches:** add admin-only insert/update/delete policies for
   `custom_content`, admin-only write for `live_tv_cache` and `sports_football_cache`; public
   read only for `published = true` custom content.
6. Add short SQL comments where shapes are provisional for later phases (`live_tv_cache`,
   `sports_football_cache`, `custom_content`, `notifications`) — do not build those features
   now. Note in the report what a deployed Supabase project would need to run as a migration
   instead of re-applying the whole file.

---

## 4. Acceptance criteria

- [ ] `npm run typecheck` passes (app **and** server).
- [ ] `npm run build` passes; `dist/` contains no server env names or non-`VITE_` secrets.
- [ ] `npm run test:api` passes. Minimum server tests (use `app.inject()` + `node:test`):
      token sign/verify round-trip; expired token rejected; tampered token rejected; wrong key
      rejected; `/api/playback` 200 / 400 / 404 cases; `/api/stream` 302 target is a valid
      signed URL; `/api/m3u8-proxy` rejects non-allowlisted host, `http://`, and private/
      loopback addresses (SSRF), and rewrites variant/segment URIs against an allowlisted
      fixture; subtitle search returns local tracks, `.vtt` is served with `text/vtt`, unknown
      id is 404, bad id is 400; `/api/uploads/presign` returns 401 without token, 403 for
      non-admin, 503 when Supabase is unconfigured.
- [ ] Manual smoke with `npm run dev:api` + `npm run dev` and `VITE_API_URL=http://localhost:8787`:
      open `/watch/movie/<id>` for a title present in `playback.sources.json` → the first source
      is the API stream, it plays, the quality selector lists HLS levels, captions can be
      enabled/switched/persisted, and reloading resumes progress. Stop the API and reload →
      demo sources play with a visible fallback notice and no crash.
- [ ] Manual smoke with no env at all → identical behavior to before this phase (demo catalog,
      demo streams, all 13 routes still render).
- [ ] `docs/ARCHITECTURE.md` exists and matches the implemented endpoints exactly; `README.md`
      and `docs/PLAN.md` checklist updated; `.env.example` documents every new variable
      (server-only ones clearly separated from `VITE_*`).
- [ ] Schema SQL applies cleanly on a fresh Supabase database and re-applying it does not
      error; `is_admin` escalation is provably blocked.

---

## 5. Environment variables (names to use)

**Client (safe to publish, `VITE_*` only):** existing ones stay unchanged. Add nothing new
unless strictly needed; `VITE_API_URL=http://localhost:8787` is the only switch for the API.

**Server-only (never `VITE_`, never logged, never in `dist/`):**

| Name | Purpose |
|---|---|
| `PORT` | API port, default `8787` |
| `SITE_ORIGIN` | Allowed CORS origin, default `http://localhost:5173` |
| `PLAYBACK_SIGNING_SECRET` | HMAC key for signed playback URLs (≥ 32 chars; required in production) |
| `PLAYBACK_TOKEN_TTL_SECONDS` | Token lifetime, default `600`, max `3600` |
| `PLAYBACK_SOURCES_FILE` | Path to licensed playback source config (default `server/config/playback.sources.json`) |
| `ALLOWED_PROXY_HOSTS` | Comma-separated allowlist for `/api/m3u8-proxy` (empty ⇒ proxy disabled, returns 403) |
| `SUBTITLE_DIR` | Local WebVTT directory (default `server/data/subtitles`) |
| `OPENSUBTITLES_API_KEY` | Optional subtitles provider key (server-side only) |
| `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` | Optional; used by `/api/uploads/presign` to verify the user JWT and read `profiles.is_admin` (service-role key stays server-side) |
| `UPLOAD_BUCKET` | Optional, default `uploads` |

`/api/uploads/presign` in this phase: verify `Authorization: Bearer <supabase access token>`
via Supabase, require `profiles.is_admin = true`, return
`{ uploadUrl, key, expiresAt }` from a storage adapter (a real Supabase Storage signed upload URL
when configured, otherwise `503 { error: "uploads_not_configured" }`). Do not trust the
`VITE_ADMIN_EMAIL` email gate for API authorization.

---

## 6. Explicitly out of scope for this phase (leave clean seams, do not build)

- Live TV (`/live-tv*`), Sports (`/sports`, `/match/:id`), Music (`/music*`), Notifications,
  Watch Parties, Stats/Upcoming/Person/Categories pages, static pages, AI mood search.
- Analytics session RPCs and admin dashboards (`upsert_analytics_session`,
  `heartbeat_analytics_session`, `get_analytics_dashboard`, `get_live_analytics_sessions`,
  `get_search_analytics_insights`) — queued for the admin/analytics milestone; only design the
  schema so they can be added without breaking changes.
- Licensed `/api/download/options` — document the contract and return `501` when unconfigured.
- Typesense/search index, TMDB server proxy, OAuth providers, CSP/deploy headers, service
  worker changes, chunk-size fix (may fix the `hls` warning only if trivial and safe).
- Any reference-site code, embeds, scrapers, torrents, or leaked keys.

**Follow-on prompts after this phase (in this order):** (1) admin analytics RPCs + dashboards +
contact inbox + custom-content library/uploads; (2) discovery parity — Top 10, mood picker and
server-side AI mood search, person pages, upcoming, categories, stats, static pages, social
share, per-route SEO/JSON-LD, notifications; (3) Live TV + Sports with server-side playlist/
fixture sync into `live_tv_cache` / `sports_football_cache`, an owned proxy, and broadcaster
deep links only; (4) Watch Parties over Supabase Realtime with the hardened RLS.

---

## 7. How to work and report back

- Work in the milestones above; keep commits/diffs small and coherent. When you make a
  non-obvious decision (token transport, subtitle rendering approach, workspace layout), record
  it in `docs/ARCHITECTURE.md` and mention it in your report.
- Run the verification commands yourself: `npm run typecheck`, `npm run build`,
  `npm run test:api`, plus the manual smoke flows. If something cannot be verified in this
  environment (e.g. a real Supabase project, a licensed stream), say so plainly.
- Final report format:
  1. **What changed** — by milestone, with file paths.
  2. **New endpoints / env vars / scripts** — one-line each.
  3. **Verification** — each command and its result (pass/fail, counts).
  4. **Not done / known limitations / risks**.
  5. **Recommended next prompt** — confirm or adjust the follow-on order in §6.

Begin by reading §0 files, then implement Milestone 1.
