import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { Title } from '../../types';
import { Skeleton } from '../ui/Skeleton';
import { PosterCard } from './PosterCard';

export function ContentRow({
  heading,
  items,
  href,
  loading = false,
  eyebrow,
}: {
  heading: string;
  items: Title[];
  href?: string;
  loading?: boolean;
  eyebrow?: string;
}) {
  const scrollerRef = useRef<HTMLDivElement>(null);
  const [canLeft, setCanLeft] = useState(false);
  const [canRight, setCanRight] = useState(false);

  const update = useCallback(() => {
    const el = scrollerRef.current;
    if (!el) return;
    setCanLeft(el.scrollLeft > 8);
    setCanRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 8);
  }, []);

  useEffect(() => {
    update();
    const el = scrollerRef.current;
    if (!el) return;
    el.addEventListener('scroll', update, { passive: true });
    const observer = new ResizeObserver(update);
    observer.observe(el);
    return () => {
      el.removeEventListener('scroll', update);
      observer.disconnect();
    };
  }, [items, loading, update]);

  const scrollBy = (direction: number) => {
    const el = scrollerRef.current;
    if (!el) return;
    el.scrollBy({ left: direction * Math.max(320, el.clientWidth * 0.8), behavior: 'smooth' });
  };

  if (!loading && items.length === 0) return null;

  return (
    <section className="relative" aria-label={heading}>
      <div className="mb-3.5 flex items-end justify-between gap-4 px-1">
        <div>
          {eyebrow ? (
            <p className="mb-1 text-[11px] font-semibold uppercase tracking-[0.2em] text-mint-400/90">
              {eyebrow}
            </p>
          ) : null}
          <h2 className="flex items-center gap-2.5 font-display text-lg font-semibold tracking-tight text-fog-50 sm:text-xl">
            <span aria-hidden className="h-4 w-1 rounded-full bg-mint-500" />
            {heading}
          </h2>
        </div>
        {href ? (
          <Link
            to={href}
            className="inline-flex shrink-0 items-center gap-0.5 text-xs font-semibold text-fog-400 transition-colors hover:text-mint-300"
          >
            View all
            <ChevronRight className="h-3.5 w-3.5" aria-hidden />
          </Link>
        ) : null}
      </div>

      <div className="group/row relative">
        <div
          ref={scrollerRef}
          className="hide-scrollbar -mx-1 flex snap-x snap-proximity gap-3 overflow-x-auto px-1 pb-1 sm:gap-4"
        >
          {loading
            ? Array.from({ length: 8 }).map((_, index) => (
                <div key={index} className="w-[132px] shrink-0 sm:w-[148px] md:w-[164px]">
                  <Skeleton className="aspect-[2/3] w-full" />
                  <Skeleton className="mt-2 h-3.5 w-3/4 rounded-md" />
                  <Skeleton className="mt-1.5 h-3 w-1/2 rounded-md" />
                </div>
              ))
            : items.map((title) => (
                <PosterCard
                  key={`${title.type}-${title.id}`}
                  title={title}
                  className="w-[132px] shrink-0 snap-start sm:w-[148px] md:w-[164px]"
                />
              ))}
        </div>

        {!loading && canLeft ? (
          <button
            type="button"
            onClick={() => scrollBy(-1)}
            aria-label={`Scroll ${heading} left`}
            className="absolute -left-3 top-[36%] hidden h-10 w-10 -translate-y-1/2 place-items-center rounded-full bg-ink-950/85 text-white ring-1 ring-white/15 backdrop-blur-md transition hover:bg-mint-500 hover:text-ink-950 focus-visible:opacity-100 md:grid md:opacity-0 md:group-hover/row:opacity-100"
          >
            <ChevronLeft className="h-5 w-5" aria-hidden />
          </button>
        ) : null}
        {!loading && canRight ? (
          <button
            type="button"
            onClick={() => scrollBy(1)}
            aria-label={`Scroll ${heading} right`}
            className="absolute -right-3 top-[36%] hidden h-10 w-10 -translate-y-1/2 place-items-center rounded-full bg-ink-950/85 text-white ring-1 ring-white/15 backdrop-blur-md transition hover:bg-mint-500 hover:text-ink-950 focus-visible:opacity-100 md:grid md:opacity-0 md:group-hover/row:opacity-100"
          >
            <ChevronRight className="h-5 w-5" aria-hidden />
          </button>
        ) : null}
      </div>
    </section>
  );
}
