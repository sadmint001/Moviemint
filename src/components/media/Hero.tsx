import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, Info, Play, Plus, Sparkles, Star } from 'lucide-react';
import type { Title } from '../../types';
import { useWatchlist } from '../../context/WatchlistContext';
import { cn, formatRuntime, watchHref } from '../../lib/format';
import { Badge } from '../ui/Badge';
import { buttonStyles } from '../ui/Button';
import { Skeleton } from '../ui/Skeleton';

const AUTO_ADVANCE_MS = 7000;

export function Hero({ items, loading = false }: { items: Title[]; loading?: boolean }) {
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const { has, toggle } = useWatchlist();

  useEffect(() => {
    setIndex(0);
  }, [items]);

  useEffect(() => {
    if (items.length < 2 || paused) return;
    const id = window.setInterval(
      () => setIndex((current) => (current + 1) % items.length),
      AUTO_ADVANCE_MS
    );
    return () => window.clearInterval(id);
  }, [items.length, paused]);

  if (loading) {
    return (
      <section aria-hidden className="relative flex min-h-[72vh] items-end overflow-hidden sm:min-h-[78vh]">
        <div className="absolute inset-0 bg-gradient-to-b from-ink-800/70 via-ink-900 to-ink-900" />
        <div className="relative mx-auto w-full max-w-[1400px] px-4 pb-16 pt-32 sm:px-6 lg:px-10">
          <Skeleton className="h-5 w-36 rounded-full" />
          <Skeleton className="mt-5 h-14 w-[min(80%,30rem)] rounded-2xl" />
          <Skeleton className="mt-4 h-4 w-[min(90%,34rem)] rounded-md" />
          <Skeleton className="mt-2 h-4 w-[min(70%,26rem)] rounded-md" />
          <div className="mt-8 flex gap-3">
            <Skeleton className="h-12 w-32 rounded-full" />
            <Skeleton className="h-12 w-36 rounded-full" />
            <Skeleton className="h-12 w-12 rounded-full" />
          </div>
        </div>
      </section>
    );
  }

  if (items.length === 0) return null;
  const active = items[index % items.length];
  const inList = has(active.type, active.id);
  const art = active.backdropUrl ?? active.posterUrl;
  const seasonCount = active.seasons?.length ?? 0;

  return (
    <section
      aria-roledescription="carousel"
      aria-label="Featured titles"
      className="relative isolate flex min-h-[74vh] items-end overflow-hidden sm:min-h-[82vh]"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
    >
      <div key={`${active.type}-${active.id}-art`} className="absolute inset-0 -z-10 animate-fade-in">
        {art ? (
          <img
            src={art}
            alt=""
            aria-hidden
            className={cn(
              'h-full w-full object-cover',
              active.backdropUrl ? 'object-center opacity-70' : 'scale-110 object-top opacity-50 blur-2xl'
            )}
          />
        ) : (
          <div className="h-full w-full bg-[radial-gradient(900px_500px_at_75%_20%,rgba(63,230,165,0.22),transparent_65%),radial-gradient(700px_420px_at_15%_30%,rgba(34,197,138,0.12),transparent_60%)]" />
        )}
        <div aria-hidden className="absolute inset-0 bg-gradient-to-t from-ink-900 via-ink-900/60 to-ink-900/25" />
        <div aria-hidden className="absolute inset-0 bg-gradient-to-r from-ink-900 via-ink-900/65 to-transparent" />
        <div aria-hidden className="absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-ink-900 to-transparent" />
      </div>

      <div className="mx-auto w-full max-w-[1400px] px-4 pb-12 pt-28 sm:px-6 sm:pb-16 lg:px-10 lg:pb-20">
        <div key={`${active.type}-${active.id}-copy`} className="max-w-2xl animate-fade-up">
          <div className="mb-4 flex flex-wrap items-center gap-2">
            <Badge tone="mint">
              <Sparkles className="h-3 w-3" aria-hidden /> Featured
            </Badge>
            <Badge tone="dark">{active.type === 'movie' ? 'Film' : 'Series'}</Badge>
            <span className="inline-flex items-center gap-1 text-sm font-semibold text-fog-100">
              <Star className="h-4 w-4 fill-mint-400 text-mint-400" aria-hidden />
              {active.rating > 0 ? active.rating.toFixed(1) : '—'}
            </span>
            {active.year ? <span className="text-sm text-fog-400">{active.year}</span> : null}
            {active.type === 'movie' && active.runtime ? (
              <span className="text-sm text-fog-400">{formatRuntime(active.runtime)}</span>
            ) : null}
            {active.type === 'tv' && seasonCount > 0 ? (
              <span className="text-sm text-fog-400">
                {seasonCount} season{seasonCount > 1 ? 's' : ''}
              </span>
            ) : null}
          </div>

          <h1 className="font-display text-4xl font-extrabold leading-[1.02] tracking-tight text-white drop-shadow-xl sm:text-5xl lg:text-7xl">
            {active.title}
          </h1>

          {active.tagline ? (
            <p className="mt-3 font-display text-sm font-medium italic text-mint-300/90 sm:text-base">
              “{active.tagline}”
            </p>
          ) : null}

          <p className="mt-4 line-clamp-3 max-w-xl text-sm leading-relaxed text-fog-300 sm:text-base">
            {active.overview}
          </p>

          <p className="mt-3 text-xs font-medium uppercase tracking-wider text-fog-500">
            {active.genres.slice(0, 3).join(' · ')}
          </p>

          <div className="mt-7 flex flex-wrap items-center gap-3">
            <Link to={watchHref(active.type, active.id, 1, 1)} className={buttonStyles('primary', 'lg')}>
              <Play className="h-5 w-5 fill-current" aria-hidden />
              Play
            </Link>
            <Link to={`/view/${active.type}/${active.id}`} className={buttonStyles('secondary', 'lg')}>
              <Info className="h-5 w-5" aria-hidden />
              More Info
            </Link>
            <button
              type="button"
              onClick={() =>
                void toggle({
                  type: active.type,
                  id: active.id,
                  title: active.title,
                  posterUrl: active.posterUrl,
                  year: active.year,
                  rating: active.rating,
                })
              }
              aria-label={inList ? `Remove ${active.title} from My List` : `Add ${active.title} to My List`}
              title={inList ? 'Remove from My List' : 'Add to My List'}
              className={buttonStyles(inList ? 'outline' : 'secondary', 'icon')}
            >
              {inList ? (
                <Check className="h-5 w-5" strokeWidth={3} aria-hidden />
              ) : (
                <Plus className="h-5 w-5" strokeWidth={2.5} aria-hidden />
              )}
            </button>
          </div>
        </div>

        {items.length > 1 ? (
          <div className="mt-10 flex items-center gap-2" role="tablist" aria-label="Choose featured title">
            {items.map((item, i) => (
              <button
                key={`${item.type}-${item.id}`}
                type="button"
                role="tab"
                aria-selected={i === index}
                aria-label={`Show featured title ${i + 1}: ${item.title}`}
                onClick={() => setIndex(i)}
                className={cn(
                  'h-1.5 rounded-full transition-all duration-300',
                  i === index ? 'w-9 bg-mint-400' : 'w-4 bg-white/25 hover:bg-white/50'
                )}
              />
            ))}
          </div>
        ) : null}
      </div>
    </section>
  );
}
