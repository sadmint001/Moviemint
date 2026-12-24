import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Clapperboard,
  Film,
  FlaskConical,
  Globe,
  Heart,
  Music,
  Newspaper,
  Search,
  Sparkles,
  Sprout,
  Trophy,
  Tv,
} from 'lucide-react';
import {
  encodeChannelParam,
  fetchLiveChannels,
  getFavouriteChannelIds,
  toggleFavouriteChannel,
  type LiveChannel,
} from '../lib/liveTv';
import { cn, usePageTitle } from '../lib/format';
import { Skeleton } from '../components/ui/Skeleton';

const CATEGORIES = [
  { id: 'All', label: 'All', icon: Globe },
  { id: 'Favourites', label: 'Favourites', icon: Heart },
  { id: 'News', label: 'News', icon: Newspaper },
  { id: 'Sports', label: 'Sports', icon: Trophy },
  { id: 'Entertainment', label: 'Entertainment', icon: Clapperboard },
  { id: 'Movies', label: 'Movies', icon: Film },
  { id: 'Music', label: 'Music', icon: Music },
  { id: 'Science', label: 'Science', icon: FlaskConical },
  { id: 'Kids', label: 'Kids', icon: Sparkles },
] as const;

function channelMonogram(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 1) return words[0].slice(0, 4).toUpperCase();
  return words
    .slice(0, 2)
    .map((w) => w[0])
    .join('')
    .toUpperCase();
}

export default function LiveTvPage() {
  usePageTitle('Live TV');
  const [channels, setChannels] = useState<LiveChannel[]>([]);
  const [loading, setLoading] = useState(true);
  const [category, setCategory] = useState('All');
  const [country, setCountry] = useState('All');
  const [search, setSearch] = useState('');
  const [favourites, setFavourites] = useState<string[]>(() => getFavouriteChannelIds());

  useEffect(() => {
    let active = true;
    void fetchLiveChannels().then((list) => {
      if (!active) return;
      setChannels(list);
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, []);

  const countries = useMemo(() => {
    const set = new Set<string>(['All']);
    for (const ch of channels) {
      if (ch.country) set.add(ch.country);
    }
    return Array.from(set).slice(0, 24);
  }, [channels]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return channels.filter((ch) => {
      if (category === 'Favourites' && !favourites.includes(ch.id)) return false;
      if (
        category !== 'All' &&
        category !== 'Favourites' &&
        !ch.category.toLowerCase().includes(category.toLowerCase())
      ) {
        return false;
      }
      if (country !== 'All' && ch.country !== country) return false;
      if (q && !ch.name.toLowerCase().includes(q) && !ch.category.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [channels, category, country, search, favourites]);

  const toggleFav = (id: string) => {
    setFavourites(toggleFavouriteChannel(id));
  };

  return (
    <div className="mx-auto max-w-[1400px] px-4 pb-16 pt-24 sm:px-6 sm:pt-28 lg:px-10">
      <header className="max-w-2xl">
        <h1 className="font-display text-3xl font-extrabold tracking-tight text-mint-400 sm:text-4xl">
          Live TV
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-fog-300">
          News, sports, entertainment, movies and music from free channels around the globe.
        </p>
        <p className="mt-3 inline-flex items-center gap-2 text-sm font-medium text-fog-200">
          <Tv className="h-4 w-4 text-mint-400" aria-hidden />
          <span>{loading ? 'Loading channels' : `${channels.length} channels`}</span>
        </p>
      </header>

      {/* Category pill strip */}
      <nav
        aria-label="Live TV categories"
        className="hide-scrollbar mt-7 flex gap-2 overflow-x-auto pb-1"
      >
        {CATEGORIES.map(({ id, label, icon: Icon }) => {
          const active = category === id;
          return (
            <button
              key={id}
              type="button"
              data-tab={id}
              onClick={() => setCategory(id)}
              className={cn(
                'nf-genre-tile inline-flex shrink-0 items-center gap-2 rounded-full px-4 py-2 text-xs font-semibold ring-1 transition-colors',
                active
                  ? 'bg-mint-500/15 text-mint-300 ring-mint-400'
                  : 'bg-white/[0.03] text-fog-200 ring-white/10 hover:bg-white/[0.08] hover:text-white'
              )}
            >
              <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden />
              <span>{label}</span>
            </button>
          );
        })}
      </nav>

      {/* Toolbar: Search + Country + TV Garden */}
      <div className="mt-4 flex flex-col gap-2.5 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search
            className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-fog-500"
            aria-hidden
          />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search channels…"
            className="h-11 w-full rounded-xl bg-white/[0.03] pl-10 pr-4 text-sm text-fog-100 outline-none ring-1 ring-white/10 placeholder:text-fog-500 focus:ring-mint-500/60"
          />
        </div>
        <div className="flex items-center gap-2.5">
          <div className="relative">
            <Globe
              className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-fog-400"
              aria-hidden
            />
            <select
              aria-label="Filter by country"
              value={country}
              onChange={(e) => setCountry(e.target.value)}
              className="h-11 appearance-none rounded-xl bg-ink-850 pl-10 pr-8 text-sm text-fog-100 outline-none ring-1 ring-white/10 focus:ring-mint-500/60"
            >
              {countries.map((c) => (
                <option key={c} value={c}>
                  {c === 'All' ? 'Country' : c}
                </option>
              ))}
            </select>
          </div>
          <Link
            to="/live-tv/garden"
            className="inline-flex h-11 shrink-0 items-center gap-2 rounded-xl bg-white/[0.03] px-4 text-sm font-medium text-fog-200 ring-1 ring-white/10 transition-colors hover:bg-white/[0.08] hover:text-white"
          >
            <Sprout className="h-4 w-4 text-mint-400" aria-hidden />
            <span>TV Garden</span>
          </Link>
        </div>
      </div>

      <p className="mt-5 text-xs text-fog-500">
        {loading ? 'Fetching directory…' : `Showing ${filtered.length} of ${channels.length} channels`}
      </p>

      {/* 6-column channel grid */}
      <div className="mt-3">
        {loading ? (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
            {Array.from({ length: 12 }).map((_, i) => (
              <Skeleton key={i} className="aspect-[4/3] w-full rounded-2xl" />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <p className="rounded-2xl bg-white/[0.03] p-6 text-sm text-fog-400 ring-1 ring-white/[0.08]">
            No channels match your filters.
          </p>
        ) : (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
            {filtered.map((ch) => {
              const isFav = favourites.includes(ch.id);
              const watchUrl = `/live-tv/watch/${encodeURIComponent(encodeChannelParam(ch))}`;
              return (
                <article
                  key={ch.id}
                  className="group relative flex aspect-[4/3] flex-col justify-between rounded-2xl bg-white/[0.03] p-3.5 ring-1 ring-white/10 transition-colors hover:bg-white/[0.06] hover:ring-mint-500/45"
                >
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => toggleFav(ch.id)}
                      aria-label={isFav ? 'Remove favourite' : 'Add favourite'}
                      className={cn(
                        'grid h-7 w-7 place-items-center rounded-full transition-colors',
                        isFav
                          ? 'bg-mint-500/20 text-mint-300'
                          : 'text-fog-500 opacity-0 group-hover:opacity-100 hover:bg-white/10 hover:text-white'
                      )}
                    >
                      <Heart className={cn('h-3.5 w-3.5', isFav && 'fill-current')} />
                    </button>
                    <span className="rounded-md bg-rose-500/20 px-2 py-0.5 text-[10px] font-bold text-rose-300 ring-1 ring-rose-500/30">
                      LIVE
                    </span>
                  </div>

                  <Link
                    to={watchUrl}
                    className="flex flex-1 flex-col items-center justify-center text-center"
                  >
                    {ch.logo ? (
                      <img
                        src={ch.logo}
                        alt=""
                        className="max-h-11 max-w-[75%] object-contain"
                      />
                    ) : (
                      <span className="font-display text-xl font-bold tracking-tight text-fog-400 group-hover:text-mint-300">
                        {channelMonogram(ch.name)}
                      </span>
                    )}
                  </Link>

                  <Link to={watchUrl} className="min-w-0">
                    <p className="truncate text-xs font-semibold text-white group-hover:text-mint-300">
                      {ch.name}
                    </p>
                    <p className="mt-0.5 flex items-center gap-2 text-[11px] text-fog-500">
                      <span className="font-medium text-fog-300">{ch.country}</span>
                      <span className="truncate">{ch.category}</span>
                    </p>
                  </Link>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
