import { Link } from 'react-router-dom';
import { Clapperboard, ExternalLink, Play } from 'lucide-react';
import { catalogSource } from '../../lib/catalog';
import { env } from '../../lib/env';

const EXPLORE = [
  { to: '/movies', label: 'Movies' },
  { to: '/series', label: 'Series' },
  { to: '/browse', label: 'Browse all' },
  { to: '/search', label: 'Search' },
];

const ACCOUNT = [
  { to: '/my-list', label: 'My List' },
  { to: '/profile', label: 'Profile' },
  { to: '/admin', label: 'Admin' },
];

export function Footer() {
  return (
    <footer className="mt-20 border-t border-white/[0.06] bg-ink-950/60">
      <div className="mx-auto grid max-w-[1400px] gap-10 px-4 py-12 sm:px-6 md:grid-cols-[1.4fr_1fr_1fr_1.2fr] lg:px-10">
        <div>
          <Link to="/" className="inline-flex items-center gap-2.5" aria-label="MovieMint — home">
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br from-mint-300 to-mint-600 text-ink-950">
              <Play className="h-4 w-4 translate-x-[1px] fill-current" aria-hidden />
            </span>
            <span className="font-display text-xl font-extrabold tracking-tight text-white">
              Movie<span className="text-mint-400">Mint</span>
            </span>
          </Link>
          <p className="mt-4 max-w-xs text-sm leading-relaxed text-fog-500">
            A crisp, night-mode cinema for discovering films and series, building your list and
            pressing play.
          </p>
          <div className="mt-4 inline-flex items-center gap-2 rounded-full bg-white/[0.04] px-3 py-1.5 text-xs text-fog-400 ring-1 ring-white/[0.06]">
            <Clapperboard className="h-3.5 w-3.5 text-mint-400" aria-hidden />
            {catalogSource === 'tmdb'
              ? 'Live catalog · TMDB'
              : 'Demo catalog · add a TMDB key to go live'}
          </div>
        </div>

        <div>
          <h3 className="text-xs font-semibold uppercase tracking-[0.18em] text-fog-500">Explore</h3>
          <ul className="mt-4 space-y-2.5 text-sm">
            {EXPLORE.map((link) => (
              <li key={link.to}>
                <Link to={link.to} className="text-fog-300 transition hover:text-mint-300">
                  {link.label}
                </Link>
              </li>
            ))}
          </ul>
        </div>

        <div>
          <h3 className="text-xs font-semibold uppercase tracking-[0.18em] text-fog-500">Account</h3>
          <ul className="mt-4 space-y-2.5 text-sm">
            {ACCOUNT.map((link) => (
              <li key={link.to}>
                <Link to={link.to} className="text-fog-300 transition hover:text-mint-300">
                  {link.label}
                </Link>
              </li>
            ))}
          </ul>
        </div>

        <div>
          <h3 className="text-xs font-semibold uppercase tracking-[0.18em] text-fog-500">About this build</h3>
          <p className="mt-4 text-sm leading-relaxed text-fog-500">
            MovieMint is a clean-room rebuild inspired by a reverse-engineering study. Catalog
            metadata is powered by TMDB when configured; demo streams are Creative Commons sample
            videos.
          </p>
          <a
            href="https://www.themoviedb.org/"
            target="_blank"
            rel="noopener noreferrer"
            className="mt-3 inline-flex items-center gap-1.5 text-xs font-semibold text-mint-400 transition hover:text-mint-300"
          >
            <ExternalLink className="h-3.5 w-3.5" aria-hidden />
            Metadata courtesy of TMDB
          </a>
        </div>
      </div>

      <div className="border-t border-white/[0.06]">
        <div className="mx-auto flex max-w-[1400px] flex-col gap-2 px-4 py-5 text-xs text-fog-600 sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-10">
          <p>© {new Date().getFullYear()} {env.siteName || 'MovieMint'}. Built as a demo project.</p>
          <p>Demo playback uses public sample videos (Blender Foundation / Google).</p>
        </div>
      </div>
    </footer>
  );
}
