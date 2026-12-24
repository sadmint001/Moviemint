import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import type { Title } from '../types';
import { browse, getGenres } from '../lib/catalog';
import { cn, usePageTitle } from '../lib/format';
import { PosterCard } from '../components/media/PosterCard';
import { Skeleton } from '../components/ui/Skeleton';

export default function CategoriesPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const tab = searchParams.get('tab') || 'All';
  const genres = ['All', ...getGenres()];
  const [items, setItems] = useState<Title[]>([]);
  const [loading, setLoading] = useState(true);

  usePageTitle(tab === 'All' ? 'Categories' : `${tab} · Categories`);

  useEffect(() => {
    let active = true;
    setLoading(true);
    void browse({
      type: 'all',
      genre: tab === 'All' ? undefined : tab,
      sort: 'popularity',
      page: 1,
    })
      .then((res) => {
        if (!active) return;
        setItems(res.items);
        setLoading(false);
      })
      .catch(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [tab]);

  return (
    <div className="mx-auto max-w-[1400px] px-4 pb-16 pt-24 sm:px-6 sm:pt-28 lg:px-10">
      <h1 className="font-display text-3xl font-extrabold tracking-tight text-white sm:text-4xl">
        Categories
      </h1>
      <p className="mt-2 text-sm text-fog-400">
        Explore movies and series by genre.
      </p>

      <nav
        aria-label="Category tabs"
        className="mt-6 grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6"
      >
        {genres.map((genre) => {
          const active = tab.toLowerCase() === genre.toLowerCase();
          return (
            <button
              key={genre}
              type="button"
              data-tab={genre}
              onClick={() => setSearchParams(genre === 'All' ? {} : { tab: genre })}
              className={cn(
                'nf-genre-tile rounded-xl px-4 py-3 text-left text-sm font-semibold ring-1 transition',
                active
                  ? 'bg-mint-500 text-ink-950 ring-mint-400'
                  : 'bg-white/[0.03] text-fog-200 ring-white/[0.08] hover:bg-mint-500/10 hover:text-mint-200 hover:ring-mint-500/40'
              )}
            >
              {genre}
            </button>
          );
        })}
      </nav>

      <div className="mt-8">
        {loading ? (
          <div className="grid grid-cols-2 gap-x-3 gap-y-6 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
            {Array.from({ length: 12 }).map((_, i) => (
              <Skeleton key={i} className="aspect-[2/3] w-full" />
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-x-3 gap-y-6 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
            {items.map((title) => (
              <PosterCard key={`${title.type}-${title.id}`} title={title} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
