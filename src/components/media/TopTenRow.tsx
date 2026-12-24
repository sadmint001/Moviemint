import { useRef } from 'react';
import { Link } from 'react-router-dom';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { Title } from '../../types';
import { Poster } from './Poster';

interface TopTenRowProps {
  items: Title[];
  loading?: boolean;
}

export function TopTenRow({ items, loading }: TopTenRowProps) {
  const scrollerRef = useRef<HTMLOListElement>(null);
  if (loading || items.length === 0) return null;
  const topTen = items.slice(0, 10);

  const scroll = (direction: -1 | 1) => {
    scrollerRef.current?.scrollBy({ left: direction * 640, behavior: 'smooth' });
  };

  return (
    <section aria-label="Top 10 on MovieMint Today" className="nf-top10-rank">
      <div className="mb-5 flex items-center justify-between gap-3 px-1">
        <div className="flex items-center gap-2.5">
          <span aria-hidden className="h-4 w-1 rounded-full bg-mint-500" />
          <h2 className="font-display text-lg font-bold tracking-tight text-fog-50 sm:text-xl">
            Top 10 on MovieMint Today
          </h2>
        </div>
        <div className="hidden items-center gap-2 sm:flex">
          <button
            type="button"
            onClick={() => scroll(-1)}
            aria-label="Scroll left"
            className="grid h-9 w-9 place-items-center rounded-full bg-white/[0.04] text-fog-200 ring-1 ring-white/10 transition hover:bg-white/[0.1] hover:text-white"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => scroll(1)}
            aria-label="Scroll right"
            className="grid h-9 w-9 place-items-center rounded-full bg-white/[0.04] text-fog-200 ring-1 ring-white/10 transition hover:bg-white/[0.1] hover:text-white"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>

      <ol
        ref={scrollerRef}
        className="hide-scrollbar flex gap-6 overflow-x-auto pb-2 sm:gap-8"
      >
        {topTen.map((item, idx) => {
          const rank = idx + 1;
          return (
            <li key={`${item.type}-${item.id}`} className="group shrink-0">
              <Link
                to={`/view/${item.type}/${item.id}`}
                title={`${item.title}${item.year ? ` (${item.year})` : ''} · ★ ${item.rating.toFixed(1)}`}
                className="flex items-end"
              >
                <span
                  aria-hidden
                  className="select-none pr-1 font-display font-extrabold leading-[0.78] tracking-tighter text-transparent transition-colors duration-200 group-hover:text-mint-500/15"
                  style={{
                    fontSize: 'clamp(4.5rem, 6vw, 6.5rem)',
                    WebkitTextStroke: '2px rgba(203, 213, 225, 0.35)',
                  }}
                >
                  {rank}
                </span>
                <div className="w-[168px] shrink-0 sm:w-[196px]">
                  <div className="relative aspect-[2/3] overflow-hidden rounded-xl ring-1 ring-white/10 transition duration-300 group-hover:-translate-y-1 group-hover:ring-mint-500/45">
                    <Poster title={item.title} posterUrl={item.posterUrl} type={item.type} />
                  </div>
                  <p className="mt-2.5 truncate font-display text-sm font-medium text-fog-200 transition group-hover:text-mint-300">
                    {item.title}
                  </p>
                </div>
              </Link>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
