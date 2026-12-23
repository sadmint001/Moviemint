import { Link } from 'react-router-dom';
import { Check, Plus, Star } from 'lucide-react';
import type { MouseEvent } from 'react';
import type { Title } from '../../types';
import { useWatchlist } from '../../context/WatchlistContext';
import { cn } from '../../lib/format';
import { Poster } from './Poster';

export function PosterCard({ title, className }: { title: Title; className?: string }) {
  const { has, toggle } = useWatchlist();
  const inList = has(title.type, title.id);
  const href = `/view/${title.type}/${title.id}`;

  const handleToggle = (event: MouseEvent<HTMLButtonElement>) => {
    event.preventDefault();
    event.stopPropagation();
    void toggle({
      type: title.type,
      id: title.id,
      title: title.title,
      posterUrl: title.posterUrl,
      year: title.year,
      rating: title.rating,
    });
  };

  return (
    <div className={cn('group relative', className)}>
      <Link to={href} className="block" aria-label={`${title.title} — view details`}>
        <div className="relative aspect-[2/3] overflow-hidden rounded-xl bg-ink-800 ring-1 ring-white/[0.06] transition-all duration-300 group-hover:-translate-y-1 group-hover:shadow-[0_20px_44px_-20px_rgba(0,0,0,0.95)] group-hover:ring-mint-500/50">
          <Poster
            title={title.title}
            posterUrl={title.posterUrl}
            type={title.type}
            year={title.year}
            className="transition-transform duration-500 group-hover:scale-[1.04]"
          />
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-ink-950/85 via-transparent to-transparent opacity-80" />
          <div className="pointer-events-none absolute inset-x-2 bottom-2 flex items-end justify-between gap-1">
            <span className="inline-flex items-center gap-1 rounded-md bg-ink-950/70 px-1.5 py-0.5 text-[11px] font-semibold text-fog-100 backdrop-blur-sm">
              <Star className="h-3 w-3 fill-mint-400 text-mint-400" aria-hidden />
              {title.rating > 0 ? title.rating.toFixed(1) : '—'}
            </span>
            <span className="rounded-md bg-white/10 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-fog-200 backdrop-blur-sm">
              {title.type === 'tv' ? 'Series' : 'Movie'}
            </span>
          </div>
        </div>
      </Link>

      <button
        type="button"
        onClick={handleToggle}
        aria-label={inList ? `Remove ${title.title} from My List` : `Add ${title.title} to My List`}
        title={inList ? 'Remove from My List' : 'Add to My List'}
        className={cn(
          'absolute right-2 top-2 z-10 grid h-8 w-8 place-items-center rounded-full backdrop-blur-md transition-all duration-200',
          inList
            ? 'bg-mint-500 text-ink-950 opacity-100 shadow-lg shadow-mint-500/25'
            : 'bg-ink-950/70 text-white ring-1 ring-white/20 opacity-100 hover:bg-mint-500 hover:text-ink-950 md:opacity-0 md:group-hover:opacity-100 md:focus-visible:opacity-100'
        )}
      >
        {inList ? (
          <Check className="h-4 w-4" strokeWidth={3} aria-hidden />
        ) : (
          <Plus className="h-4 w-4" strokeWidth={2.5} aria-hidden />
        )}
      </button>

      <Link to={href} className="mt-2 block px-0.5">
        <h3 className="truncate text-sm font-semibold text-fog-100 transition-colors group-hover:text-mint-300">
          {title.title}
        </h3>
        <p className="mt-0.5 truncate text-xs text-fog-500">
          {title.year ?? '—'}
          {title.genres[0] ? ` · ${title.genres[0]}` : ''}
        </p>
      </Link>
    </div>
  );
}
