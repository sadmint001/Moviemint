# MovieMint

MovieMint is a clean-room, Netflix-style movie and series discovery SPA built with React 19, TypeScript, Vite, Tailwind CSS 4, React Router 7, Supabase, and hls.js. It includes a demo catalog and demo playback so the full interface works without secrets.

## Quick start

```powershell
npm install
npm run dev
```

Open `http://localhost:5173`. The default experience is zero-config demo mode.

## Environment

Copy `.env.example` to `.env.local`, then configure only the services you need:

- `VITE_SITE_NAME` / `VITE_SITE_URL`: branding and auth redirect origin.
- `VITE_TMDB_API_KEY`: enables live TMDB metadata. In production, proxy TMDB through an owned backend instead of exposing the key in the browser.
- `VITE_API_URL`: enables an owned `/api/stream` source for licensed playback.
- `VITE_DEMO_HLS_URL`: optional public demo HLS stream.
- `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY`: enables cloud auth, profiles, and watchlists. Never use the service-role key.
- `VITE_ADMIN_EMAIL`: optional exact-email admin preview gate.

If Supabase is not configured, accounts and watchlists use browser local storage.

## Supabase setup

1. Create a Supabase project.
2. Add the project URL and anon key to `.env.local`.
3. Open the Supabase SQL Editor and run `supabase/schema.sql`.
4. Restart Vite and sign up or sign in.

The schema creates profiles, watchlists, analytics events, parties, notifications, contact messages, cache tables, and custom content with RLS policies.

## Scripts

```powershell
npm run typecheck
npm run build
npm run dev
npm run preview
```

## Project structure

- `src/pages`: routed screens
- `src/components`: layout, media, player, and UI components
- `src/context`: auth, watchlist, and toast state
- `src/lib`: catalog, TMDB, progress, storage, analytics, env, and player source helpers
- `public`: PWA assets and service worker
- `supabase/schema.sql`: optional cloud database schema
- `docs/PLAN.md`: architecture and roadmap

## Routes

`/`, `/movies`, `/series`, `/browse`, `/search`, `/view/:type/:id`, `/watch/:type/:id`, `/my-list`, `/login`, `/signup`, `/profile`, `/admin`, and 404 fallback.

## Demo playback

Demo playback uses public legal sample videos, including Blender Foundation / Google sample assets. It is not a source for licensed catalog streaming. Production playback should use signed URLs from an owned API under `VITE_API_URL`.

## Security

- The browser may contain TMDB and Supabase anon configuration, but no private secret should be prefixed with `VITE_`.
- Supabase RLS is required for real authorization. The admin route is only a UI gate.
- Demo admin accounts use `@moviemint.local`; the exact `VITE_ADMIN_EMAIL` is supported too.
- No keys were copied from any third-party site, torrent scraper, or ad provider.

For planned backend, live TV, sports, watch parties, and engagement features, see `docs/PLAN.md`.
