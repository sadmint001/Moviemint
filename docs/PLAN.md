# MovieMint — Development Plan

> A clean-room rebuild inspired by the architecture recovered from `auramovies.top`.
> MovieMint keeps the good product ideas (fast SPA catalog, unified search, direct-player
> fallback chain, personal lists, PWA) and replaces every questionable part (leaked API
> keys, third-party torrent/scraper downloads) with owned, configurable, legal-by-default
> components.

---

## 1. Product goal

MovieMint is a Netflix-style **discovery and playback SPA** for movies and series:

- Rich home page (hero + horizontal rows) backed by TMDB when a key is configured.
- Browse / filter by type, genre and sort order.
- Instant search.
- Title details with cast, seasons/episodes, trailers and similar titles.
- In-app player with HLS support, resume progress and multiple source strategies.
- Personal watchlist, profiles and email/password auth (Supabase when configured).
- Admin dashboard skeleton (catalog health, local analytics, feature flags).
- Installable PWA, SEO-ready metadata, accessible dark UI.

**Default zero-config experience ("Demo mode")**: with no API keys at all the app runs
on a bundled demo catalog (real poster art from the public TMDB image CDN, Blender
open-movie sample streams) so the product can be evaluated and developed offline.

---

## 2. Architecture

```
┌──────────────────────────── Browser (MovieMint SPA) ────────────────────────────┐
│ React 19 + TypeScript + Vite + Tailwind CSS 4 + React Router                    │
│                                                                                 │
│  Catalog service ──► TMDB v3 API (live mode, key from env)                      │
│        │         └─► demo catalog (demo mode, bundled)                          │
│  Auth / Watchlist / Progress ──► Supabase JS (if configured) or localStorage    │
│  Analytics tracker ──► local ring buffer + optional Supabase `analytics_events` │
│  Player ──► HLS.js for .m3u8 / native <video> for mp4 / optional embed iframe   │
└─────────────────────────────────────────────────────────────────────────────────┘
            │ (optional, phase 2)                     │ (optional)
            ▼                                         ▼
   Custom API (own server)                      Supabase project
   /api/stream, /api/subtitles,                 auth, profiles, watchlist,
   /api/download/options, /api/music/*          analytics_events, RLS
```

### Key architectural decisions

| Decision | Choice | Why |
|---|---|---|
| Build tool | Vite + React 19 + TS | Same class of stack as the original, fast and typed. |
| Styling | Tailwind CSS 4 + small design tokens in `index.css` | Utility speed + one place for the MovieMint look. |
| Routing | React Router 7, lazy-loaded pages | Mirrors the original's per-route code splitting. |
| Content source | TMDB v3 via a typed `catalog` service | Legal, stable metadata + images. |
| Data/auth | Supabase (optional) with localStorage fallback | Works instantly with no backend; upgrades cleanly. |
| Secrets | **Never** `VITE_`-prefixed for third-party APIs | The original leaked every key in its JS bundle. |
| Playback | HLS.js + demo sample streams; backend contract reserved | Legal demo streams out of the box; swap in owned sources later. |
| Embeds | Optional, off by default, sandboxed iframe | No ad-injection stripping, no piracy embeds. |
| PWA | Hand-written manifest + service worker | Minimal, transparent, no heavy plugin. |

---

## 3. Directory layout

```
MovieMint/
├─ docs/
│  ├─ PLAN.md               ← this file
│  └─ ARCHITECTURE.md       ← data contracts & env reference (phase 2)
├─ public/
│  ├─ favicon.svg
│  ├─ manifest.webmanifest
│  ├─ robots.txt
│  ├─ sitemap.xml
│  └─ sw.js
├─ supabase/
│  └─ schema.sql            ← tables, RLS, RPC stubs (apply in Supabase SQL editor)
├─ src/
│  ├─ main.tsx
│  ├─ App.tsx
│  ├─ index.css
│  ├─ types.ts
│  ├─ lib/       env, tmdb, demoData, catalog, format, storage, playerSources, analytics
│  ├─ context/   AuthContext, WatchlistContext, ToastContext
│  ├─ components/ layout, ui, media, player
│  └─ pages/     Home, Browse (Movies/Series), Search, Title, Watch, MyList,
│                Login/Signup, Profile, Admin, NotFound
├─ .env.example
├─ index.html
├─ package.json
├─ tsconfig.json
└─ vite.config.ts
```

---

## 4. Routes

| Route | Page | Notes |
|---|---|---|
| `/` | Home | Hero rotator + rows |
| `/movies`, `/series` | Browse | `type` preset, genre + sort filters via query string |
| `/browse` | Browse | All types |
| `/search` | Search | `?q=`, debounced |
| `/view/:type/:id` | Title details | `type` = `movie` \| `tv` |
| `/watch/:type/:id` | Player | `?s=season&e=episode` for series |
| `/my-list` | Watchlist | Requires account (or guest list) |
| `/login`, `/signup` | Auth | Supabase or demo auth |
| `/profile` | Profile | Account + viewing stats |
| `/admin` | Admin | Local analytics, catalog source, roadmap |
| `*` | 404 | |

---

## 5. Data model (TypeScript)

```ts
type MediaType = 'movie' | 'tv';

interface Title {
  id: number; type: MediaType; title: string; overview: string;
  posterUrl: string | null; backdropUrl: string | null;
  year: string | null; genres: string[]; rating: number; voteCount: number;
  popularity: number; runtime?: number | null; seasons?: number | null;
  tagline?: string; status?: string; trailerKey?: string | null;
  cast?: CastMember[]; imdbId?: string | null;
}

interface Episode { id: number; season: number; episode: number; name: string;
  overview: string; stillUrl: string | null; runtime: number | null; airDate: string | null; }

interface CatalogQuery { type?: MediaType | 'all'; genre?: string;
  sort?: 'popularity' | 'rating' | 'newest' | 'title'; page?: number; }

interface CatalogResult { items: Title[]; totalPages: number; totalResults: number; }
```

`src/lib/catalog.ts` exposes the same async API in both modes:
`getTrending()`, `getHero()`, `getByCategory(category)`, `browse(query)`,
`search(query)`, `getTitle(type, id)`, `getSimilar(type, id)`, `getEpisodes(type, id, season)`,
`getGenres()`.

---

## 6. Design language

- **Mood**: late-night cinema, near-black green-tinted surfaces, one confident mint accent.
- **Palette**: background `#070b0a`, surface `#0e1513`, border `rgba(255,255,255,.08)`,
  accent `#3fe6a5` (mint) → `#8cf5c9`, text `#eff7f3`, muted `#8fa39b`.
- **Type**: `Outfit` for display, `Inter` for UI/body.
- **Components**: glassy top nav, cinematic hero with blurred art + gradient scrims,
  poster cards with hover lift + rating pill + quick-add button, horizontally scrolling
  rows with arrow controls, pill filters, rounded-2xl surfaces, skeleton loaders,
  toast notifications, responsive down to 360 px.

---

## 7. Phased roadmap

### Phase 1 — Foundation & MVP (this pass)
- [x] Plan, repo scaffold, tooling config, `.gitignore`, `.env.example`.
- [x] Design tokens, global CSS, fonts, favicon, manifest, robots, sitemap, service worker.
- [x] Types + `env` module + catalog service (TMDB live branch + demo branch).
- [x] Demo dataset (20+ movies/series with verified poster art, cast, episodes).
- [x] UI primitives: Button, Badge, Skeleton, EmptyState, Toast, Poster, TopNav, Footer.
- [x] Pages: Home, Browse (movies/series/all + filters), Search, Title, Watch, MyList,
      Login/Signup, Profile, Admin, 404.
- [x] Auth context (Supabase or local demo) + Watchlist context + watch progress.
- [x] Player with HLS.js, custom controls, resume, source selector, demo streams.
- [x] Local analytics tracker + Admin overview.
- [x] `supabase/schema.sql` (tables + RLS) for optional cloud upgrade.
- [x] Build passes (`npm run build`) and key pages verified in headless browser.

### Phase 2 — Backend & real playback
- Own API service (Node/Fastify + Caddy) implementing the contract documented in
  `docs/ARCHITECTURE.md`: `/api/stream`, `/api/m3u8-proxy`, `/api/subtitles/search`,
  `/api/download/options` (licensed provider), `/api/uploads/presign`.
- Signed playback URLs, subtitle files (WebVTT), audio tracks, quality selector.
- Typesense (or Postgres FTS) index for instant search + facets.
- Live TV aggregator from public, licensed M3U playlists into `live_tv_cache`.
- Sports fixtures cache + news feeds + broadcaster deep links.

### Phase 3 — Engagement & scale
- AI recommendations (Gemini/OpenAI called **server-side**), mood search.
- Watch parties (Supabase Realtime on three tables), notifications, push.
- Music module (backend proxy + YouTube IFrame), stats page, TV/D-pad mode.
- i18n, A/B hero, full analytics dashboard with CSV export, Sentry, rate limiting.

---

## 8. Security & compliance checklist

- [x] No third-party API keys in client code; `.env*` git-ignored.
- [x] Supabase anon key only in client; RLS enabled on every table in `schema.sql`.
- [x] Admin route checks a role/email only as UX; real protection must be server-side RLS.
- [x] Demo streams are Creative Commons (Blender Foundation) samples.
- [x] No torrent scrapers, no TeraBox resolvers, no ad-stripping embed guards.
- [ ] Rotate any key ever copied from the original site (do not reuse them).
- [ ] CSP headers at host (Netlify `_headers` / Caddy) in deployment phase.

---

## 9. Verification plan

1. `npm run typecheck` — zero TS errors.
2. `npm run build` — production bundle succeeds.
3. `npm run preview` + headless Chrome screenshots of `/`, `/movies`, `/search?q=…`,
   `/view/movie/<id>`, `/watch/movie/<id>`, `/login`, `/admin` at desktop and mobile widths.
4. Manual checks: add/remove watchlist persists after reload, demo login works, video
   controls play the sample HLS stream, browse filters update URL + results, 404 works.
