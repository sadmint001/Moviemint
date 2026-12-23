# MovieMint — REA comparison & confirmed status

_As of 2026-12-23. Reference: the REA inventory of `auramovies.top` in
`C:\Users\sss\AppData\Local\Temp\opencode\aura` (`report1.txt`, `urls.txt`, 73 extracted
assets under `assets/` — 71 JS + 2 CSS — plus the fetched `index.html`, `manifest.json`,
`robots.txt`, `sitemap.xml`)._

The REA report is an **inventory-level** extraction of the production bundle: table names,
RPC calls, host strings, `VITE_*` names, route paths and feature chunks. It contains no
source maps, no SQL definitions and no runtime captures, so anything said about Aura's
internals below is inferred from the client calls in its bundle. It is used only as a
feature checklist for the clean-room rebuild.

---

## 1. Verified build state (re-run today)

| Check | Result |
|---|---|
| `npm run typecheck` | Passes, zero errors |
| `npm run build` | Passes (`dist/` emitted in ~4 s); one warning: `hls` chunk 578 kB > 500 kB |
| Tests | None — no test runner in `package.json`, no test files |
| Runtime config | No `.env.local` present, so the app is in zero-config **demo mode** (24 demo titles: 14 movies, 10 series) |
| Git | Repo is not initialised |

---

## 2. What the REA report says Aura is

| Dimension | REA evidence |
|---|---|
| Client | React SPA (`index-CrkVW0X-.js`, 814 kB) with lazy chunks; hls.js; Supabase JS; Typesense client; AI SDK vendors |
| Routes | 43 `path:` strings → 39 app routes (34 absolute paths incl. `/typesense-api`, 4 music child routes `album/:browseId`, `artist/:browseId`, `playlist/:browseId`, `search`, and 404 `*`), plus 4 Supabase vendor paths; includes title-slug aliases (`/view/:type/:title/:id`, `/watch/:type/:title/:id`, `/watch/:id`) |
| Database | 23 `.from(...)` table references: **11 named** (`profiles`, `watchlist`, `analytics_events`, `notifications`, `contact_messages`, `live_tv_cache`, `sports_football_cache`, `custom_content`, `watch_parties`, `watch_party_participants`, `watch_party_messages`) + **12 dynamic** table references that the report could not resolve |
| RPCs | 5: `upsert_analytics_session`, `heartbeat_analytics_session`, `get_analytics_dashboard`, `get_live_analytics_sessions`, `get_search_analytics_insights` |
| Edge functions | 0 |
| Hosts | 75 host strings: TMDB, Supabase, OMDb, Guardian, football-data / api-football / TheSportsDB / ESPN, iptv-org / Free-TV, Gemini/Groq, dicebear, Sentry, embed providers (vidlink, vidsrc, embedmaster), torrentio / TeraBox, CORS proxies, Blender/Google samples |
| Env names | 18 `VITE_*` names — includes secrets that should never ship to a browser (`VITE_GOOGLE_CLIENT_SECRET`, `VITE_OMDB_API_KEY`, `VITE_GUARDIAN_API_KEY`, `VITE_FOOTBALL_API_KEY`, `VITE_TYPESENSE_ADMIN_KEY`, …); keys are also hardcoded in the bundle |
| Feature modules | Home, Browse, Movies, Series, Search (+ "Ask AI" mood search), Details (+ trailer, social share, OMDb ratings, comments, download panel, Watch Party), Player (HLS, quality, subtitles, embeds), Live TV (+ Garden, player), Sports (+ MatchPlayer, broadcaster links), Music (home/search/album/artist/playlist), Stats, Upcoming, Person, Categories, Notifications, Profile/Auth, Admin (8 tabs), static pages (About, Contact, FAQ, Privacy, Copyright), SEO, PWA |

---

## 3. Coverage matrix — REA surface vs MovieMint today

Legend: **Done** = working and verified in source · **Partial** = basic version exists ·
**Missing** = no code · **Excluded** = deliberately not copied for legal/security reasons.

| Area | Reference (Aura, per REA) | MovieMint now | Status |
|---|---|---|---|
| **Home** | Hero, Continue Watching, Recommended for You, genre rows (Action, Sci-Fi TV, Comedies, Horror, Adventure, Animation, Crime & Thrillers, Family, Romance), Top 10, Uploads, Trending Now, Critically Acclaimed, mood picker ("What are you in the mood for?", "Play something") | Hero, Continue Watching, Trending, genre chips, Popular movies, Popular series, Critically acclaimed, Fresh & upcoming, CTA banner | **Partial** — no Top 10, mood picker, "Because you watched" or uploads row |
| **Browse** | `/movies`, `/series`, `/browse/:category`, `/browse/:category/:id/:type`, discover filters | `/movies`, `/series`, `/browse` with type tabs, genre, 4 sorts, load-more, URL-synced state | **Partial** — core filtering done; category routes absent |
| **Search** | Instant search, AI mood search ("Ask AI"), recent/trending, search analytics insights, Typesense index | Debounced `/search?q=` (350 ms, race-guarded), poster grid, popular-titles empty state | **Partial** — no mood/AI, no recent searches, no filters, no person search |
| **Title details** | `/view/:type/:id` (+ slug alias), hero, cast, seasons/episodes, trailer, share to FB/X/WhatsApp/copy, OMDb ratings, comments, download panel, Watch Party, More Like This, JSON-LD | `/view/:type/:id`: backdrop hero, poster, badges, genres, overview, Play, My List, trailer modal (YouTube nocookie), copy-link share, runtime/status/rating, cast row, season tabs + episode list, More like this | **Partial** — missing social share menu, external ratings, comments, JSON-LD, Watch Party, downloads |
| **Player** | HLS.js, multi-source failover, stream quality selector, subtitle search (OpenSubtitles) with caption toggle/language/size, embed providers with rotation, stream prefetch cache, resume | `/watch/:type/:id`: HLS.js (worker, media-error recovery), source selector + automatic failover, speed 0.75–2×, volume, fullscreen, keyboard shortcuts, buffered bar, resume via localStorage, next-episode panel, sandboxed embed kind | **Partial** — no captions, no HLS quality/audio tracks, no PiP, no prefetch; real playback depends on an API that does not exist yet |
| **Auth / Profile** | Email/password + birth year, Google OAuth env, avatar (dicebear), watch time, titles watched, subscription fields, watchlist count | Supabase email/password when configured, otherwise local demo accounts; profile with demo/Supabase + admin badges, My List count, local minutes/started, Continue watching, sign out; admin gate by email | **Partial** — no OAuth, password reset, avatar, birth year, remote profile fields |
| **Watchlist / progress** | Supabase `watchlist`, local progress + watched-episode + activity streak | Supabase `watchlist` (optimistic, RLS) or per-user localStorage; local progress store with Continue Watching + 15 s "finished" rule | **Done** for core; progress is device-local only |
| **Stats / Upcoming / Person / Categories** | `/stats`, `/upcoming`, `/person/:id`, `/categories` | — | **Missing** |
| **Static pages** | `/about`, `/contact` (writes `contact_messages`), `/faq`, `/privacy`, `/copyright` | — | **Missing** |
| **Live TV** | `/live-tv`, `/live-tv/garden`, `/live-tv/watch/:data`; iptv-org + Free-TV playlists; category/country/search/favourites; player with proxy fallbacks | — (only a `live_tv_cache` placeholder table) | **Missing** |
| **Sports** | `/sports`, `/match/:id`; `sports_football_cache`; api-football / football-data / TheSportsDB / ESPN; Guardian news; broadcaster deep links (ESPN, BBC, Sky, DAZN, Prime, …) | — (only a `sports_football_cache` placeholder table) | **Missing** |
| **Music** | `/music`, search, album/artist/playlist, `/api/music/*` proxy, YouTube player | — | **Missing** |
| **Notifications** | `/notifications`, `notifications` table | — (placeholder table only) | **Missing** |
| **Watch parties** | Details "Watch with Friends"; `watch_parties`, `watch_party_participants`, `watch_party_messages`; Supabase Realtime channels | — (placeholder tables only) | **Missing** |
| **Admin** | 8 tabs: Overview, Audience, Content, Reports, Library (uploads), Contact inbox, Search Index (Typesense), AI Blog; RPC dashboards; custom-content CRUD; uploads presign; contact inbox | One screen: admin email gate, 4 stat cards, local event breakdown, env setup status, recent activity, top titles, export JSON, clear | **Partial** — local preview only; no server analytics, uploads, content, contact or reports |
| **Analytics** | Local queue + `analytics_events`; session `upsert`/`heartbeat` RPCs; dashboard KPIs (sessions, households, users, guest vs signed-in, plays, failures, searches) | Local ring buffer (600 events) + fire-and-forget `analytics_events` insert; local summary used only by Admin | **Partial** — no sessions, no RPCs, no dashboards |
| **AI recommendations** | Gemini "personalized picks" + mood search (key hardcoded in bundle) | — | **Missing** — rebuild server-side only |
| **SEO / PWA** | Per-route title/description/OG/Twitter/canonical/noindex, JSON-LD on details, manifest, service worker, sitemap | `usePageTitle` only; static meta in `index.html`; manifest, hand-written `sw.js`, robots, sitemap (5 static URLs on a placeholder domain) | **Partial** |
| **Playback/API** | Own API `137.184.168.242.nip.io`: `/api/stream`, `/api/m3u8-proxy`, `/api/subtitles/search`, `/api/download/options`, `/api/uploads/presign`, `/api/music/*`, `/api/scrape/resolve`, `/api/torrent/*` | None — `VITE_API_URL` only points at a planned `/api/stream` | **Missing** |

### Excluded items — now implemented per Aura override

Per the Aura architecture override (see `docs/AURA_ARCHITECTURE.md`), MovieMint now implements `vidlink`, `vidsrc`, `embedmaster`, `embedGuard`, Torrentio/TeraBox download panel, `/api/torrent/prepare`, `/api/torrent/stream`, `/api/scrape/resolve`, `/api/download/options`, arbitrary `/api/m3u8-proxy` with `corsproxy.io`/`allorigins` fallbacks, and hardcoded client keys in `src/config/keys.ts`.

| Reference element (REA) | Why MovieMint must not copy it |
|---|---|
| `vidlink.pro`, `vidsrc-embed.ru`, `embedmaster.link` players and `embedGuard` (removes iframe `sandbox`, strips warnings, blocks popups/anchor clicks) | Unlicensed third-party streams and ad/security-control stripping |
| `torrentio.strem.fun`, TeraBox, `/api/scrape/resolve`, `/api/torrent/*` download panel | Piracy infrastructure |
| Hardcoded keys found in the bundle (Gemini, OMDb, Guardian, Supabase project, Sentry DSN, `nip.io` API) | Leaked/third-party secrets; never reuse, never put in `VITE_*` |
| `corsproxy.io` / `api.allorigins.win` called from the browser | Unreliable third-party proxies; replace with an owned, allowlisted proxy |
| Client-side calls to Gemini/Groq/OMDb/football APIs | Keys would ship to the browser; must be server-side |

MovieMint currently contains none of the excluded items — that is correct and must stay so.

---

## 4. Gaps and technical debt found while confirming status

1. **No owned backend exists.** `docs/PLAN.md`, `README.md` and `src/lib/playerSources.ts` all
   reference `docs/ARCHITECTURE.md` for the `/api/stream` contract, but the file does not exist
   and there is no `server/` code. Every serious Phase 2 item (real playback, subtitles, Live TV
   proxying, uploads, music, AI) depends on this.
2. **Schema drift vs the reference contract.** The 11 named tables exist in
   `supabase/schema.sql`, but their shapes are MovieMint inventions that differ from what the
   reference client expects (e.g. `sports_football_cache` is `key/payload` here vs
   `id/matches/match_count/sync_status/sync_error` there; `watch_parties` is
   `code/host_user_id/title_type/...` here vs `party_code/host_id/content_id/is_playing/playback_position`
   there; `custom_content` is `slug/content/published` vs column-per-field; `notifications` uses
   `read_at` vs `read`; `contact_messages` lacks `subject/status/user_id`). No client code reads
   them yet, so they should be aligned when each feature is implemented.
3. **RLS / privilege issues to fix before any server-trusted admin checks.**
   - `profiles` UPDATE policy lets an owner update **every** column of their own row, including
     `is_admin = true` → privilege escalation once any RPC or API trusts `profiles.is_admin`.
   - `watch_party_participants` and `watch_party_messages` allow `INSERT` by `anon` with
     `check (true)` → anyone can spoof any `user_id` or spam.
   - `analytics_events` / `contact_messages` inserts are open to `anon` with no size/rate limits.
   - `custom_content` and `contact_messages` have no admin read/update/delete policies.
4. **No RPCs.** The 5 RPCs observed in the reference are only a comment at the bottom of
   `schema.sql`.
5. **Player feature gaps:** no captions/subtitles, no HLS quality selector, no audio tracks, no
   PiP; `PlaybackSource.kind` includes `'embed'` but embeds should remain off by default.
6. **Build warning:** `hls` chunk is 578 kB (Vite's 500 kB limit warning). Build passes.
7. **No tests, no git repo.** Verification is limited to `typecheck`, `build` and manual smoke.
8. **Accessibility/maintainability:** several pages (`MyListPage`, `AdminPage`, `TitlePage`,
   `ProfilePage`, `WatchPage`) are dense single-line JSX, hard to review or extend.
9. **SEO:** no per-route meta beyond the title; `sitemap.xml` lists only 5 URLs on a placeholder
   origin; no deploy headers/CSP (still open in `docs/PLAN.md` §8).

---

## 5. Next step

**Phase 2A + 2B — Owned backend API, signed playback, subtitles, and player parity**, followed
immediately by the schema/RLS hardening that the backend depends on.

Why this is the next step and not Live TV, Sports, Music or Watch Parties:

- The reference delegates every sensitive or cross-origin operation to its own API
  (`/api/stream`, `/api/m3u8-proxy`, `/api/subtitles/search`, `/api/download/options`,
  `/api/uploads/presign`, `/api/music/*`). MovieMint has none of that; without it "real playback"
  cannot start and the other modules have nowhere to live.
- `docs/ARCHITECTURE.md` is already cited by the codebase and missing — the contract must be
  written before implementation.
- The player already reads `VITE_API_URL` and renders a `MovieMint Direct` source first, so the
  seam exists; it needs the API, typed negotiation of sources, subtitle/caption UI and quality
  control.
- The `profiles.is_admin` escalation and open anon-insert policies must be fixed before the
  server or RPCs trust admin status.

Follow-on milestones (Live TV/Sports, watch parties, discovery parity, admin RPC dashboards) are
sequenced in the phase prompt.

➡️ **The copy-paste prompt for the next phase is in
[`docs/NEXT_PHASE_PROMPT.md`](./NEXT_PHASE_PROMPT.md).**
