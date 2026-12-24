import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Sparkles } from 'lucide-react';
import { catalogSource, getGenres, getHomeData, type HomeData } from '../lib/catalog';
import { useContinueWatching } from '../lib/progress';
import { track } from '../lib/analytics';
import { usePageTitle } from '../lib/format';
import { useAuth } from '../context/AuthContext';
import { Hero } from '../components/media/Hero';
import { ContentRow } from '../components/media/ContentRow';
import { ContinueWatchingRow } from '../components/media/ContinueWatchingRow';
import { TopTenRow } from '../components/media/TopTenRow';
import { buttonStyles } from '../components/ui/Button';

const EMPTY: HomeData = {
  hero: [],
  trending: [],
  popularMovies: [],
  popularSeries: [],
  topRated: [],
  fresh: [],
};

export default function HomePage() {
  usePageTitle();
  const { user } = useAuth();
  const [data, setData] = useState<HomeData>(EMPTY);
  const [loading, setLoading] = useState(true);
  const continueWatching = useContinueWatching();
  const genres = getGenres();

  useEffect(() => {
    let active = true;
    track('home_view');
    getHomeData()
      .then((result) => {
        if (!active) return;
        setData(result);
        setLoading(false);
      })
      .catch((err) => {
        console.error('[home] failed to load', err);
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <div>
      <Hero items={data.hero} loading={loading} />

      <div className="mx-auto max-w-[1400px] px-4 sm:px-6 lg:px-10">
        {catalogSource === 'demo' && !loading ? (
          <div className="mb-8 flex flex-col gap-2 rounded-2xl border border-mint-500/15 bg-mint-500/[0.05] px-4 py-3.5 text-sm text-fog-300 sm:flex-row sm:items-center sm:gap-3">
            <Sparkles className="hidden h-4 w-4 shrink-0 text-mint-400 sm:block" aria-hidden />
            <p className="leading-relaxed">
              <span className="font-semibold text-mint-200">You’re browsing the demo catalog.</span>{' '}
              Add <code className="rounded bg-white/10 px-1.5 py-0.5 text-xs">VITE_TMDB_API_KEY</code> to{' '}
              <code className="rounded bg-white/10 px-1.5 py-0.5 text-xs">.env.local</code> to browse live
              TMDB movies and series — the interface stays exactly the same.
            </p>
          </div>
        ) : null}
      </div>

      <div className="mx-auto max-w-[1400px] space-y-10 px-4 pb-6 sm:px-6 lg:space-y-12 lg:px-10">
        {continueWatching.length > 0 ? (
          <ContinueWatchingRow items={continueWatching.slice(0, 10)} />
        ) : null}

        <ContentRow
          eyebrow="Popular now"
          heading="Trending this week"
          items={data.trending}
          href="/browse"
          loading={loading}
        />

        <TopTenRow items={data.trending} loading={loading} />

        <section aria-label="Browse by genre">
          <div className="mb-3.5 flex items-center justify-between gap-2.5 px-1">
            <div className="flex items-center gap-2.5">
              <span aria-hidden className="h-4 w-1 rounded-full bg-mint-500" />
              <h2 className="font-display text-lg font-semibold tracking-tight text-fog-50 sm:text-xl">
                Explore by genre
              </h2>
            </div>
            <Link to="/categories" className="text-xs font-semibold text-mint-400 hover:text-mint-300">
              All categories →
            </Link>
          </div>
          <nav className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
            {genres.map((genre) => (
              <Link
                key={genre}
                data-tab={genre}
                to={`/categories?tab=${encodeURIComponent(genre)}`}
                className="nf-genre-tile rounded-xl border border-white/[0.08] bg-white/[0.03] px-4 py-3 text-sm font-medium text-fog-200 transition-all duration-200 hover:-translate-y-0.5 hover:border-mint-500/40 hover:bg-mint-500/[0.08] hover:text-mint-200"
              >
                {genre}
              </Link>
            ))}
          </nav>
        </section>

        <ContentRow
          heading="Popular movies"
          items={data.popularMovies}
          href="/movies"
          loading={loading}
        />
        <ContentRow
          heading="Binge-worthy series"
          items={data.popularSeries}
          href="/series"
          loading={loading}
        />
        <ContentRow
          heading="Critically acclaimed"
          items={data.topRated}
          href="/browse?sort=rating"
          loading={loading}
        />
        <ContentRow
          heading="Fresh & upcoming"
          items={data.fresh}
          href="/browse?sort=newest"
          loading={loading}
        />

        <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-ink-800 via-ink-850 to-ink-900 p-7 ring-1 ring-white/[0.07] sm:p-10">
          <div
            aria-hidden
            className="pointer-events-none absolute -right-16 -top-24 h-72 w-72 rounded-full bg-mint-500/20 blur-3xl"
          />
          <div
            aria-hidden
            className="pointer-events-none absolute -bottom-24 left-1/3 h-56 w-56 rounded-full bg-mint-600/10 blur-3xl"
          />
          <div className="relative flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
            <div className="max-w-xl">
              <p className="text-xs font-semibold uppercase tracking-[0.22em] text-mint-400">
                Your watchlist, minus the guesswork
              </p>
              <h2 className="mt-3 font-display text-2xl font-bold tracking-tight text-white sm:text-3xl lg:text-4xl">
                Your next favorite is already here.
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-fog-400 sm:text-base">
                Mint a list, press play and pick up where you left off on any screen. MovieMint keeps
                discovery fast and the interface out of your way.
              </p>
            </div>
            <div className="flex flex-wrap gap-2.5">
              <Link to="/browse" className={buttonStyles('primary', 'md')}>
                Browse all titles
                <ArrowRight className="h-4 w-4" aria-hidden />
              </Link>
              {!user ? (
                <Link to="/signup" className={buttonStyles('secondary', 'md')}>
                  Create free account
                </Link>
              ) : (
                <Link to="/my-list" className={buttonStyles('secondary', 'md')}>
                  Open My List
                </Link>
              )}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
