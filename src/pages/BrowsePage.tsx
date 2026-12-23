import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ChevronDown, Clapperboard, RotateCcw } from 'lucide-react';
import type { BrowseSort, CatalogResult, MediaType, Title } from '../types';
import { browse, getGenres } from '../lib/catalog';
import { cn, usePageTitle } from '../lib/format';
import { PosterCard } from '../components/media/PosterCard';
import { EmptyState } from '../components/ui/EmptyState';
import { Button } from '../components/ui/Button';
import { Skeleton } from '../components/ui/Skeleton';

type PresetType = 'movie' | 'tv' | 'all';
type FilterType = MediaType | 'all';

const SORT_OPTIONS: Array<{ value: BrowseSort; label: string }> = [
  { value: 'popularity', label: 'Most popular' },
  { value: 'rating', label: 'Highest rated' },
  { value: 'newest', label: 'Newest first' },
  { value: 'title', label: 'A → Z' },
];

const COPY: Record<PresetType, { title: string; blurb: string }> = {
  movie: { title: 'Movies', blurb: 'Big-screen thrills, quiet dramas and everything in between.' },
  tv: { title: 'Series', blurb: 'Binge-worthy stories, season after season.' },
  all: { title: 'Browse everything', blurb: 'Filter the whole library by type, genre and popularity.' },
};

const TYPE_TABS: Array<{ value: FilterType; label: string }> = [
  { value: 'all', label: 'All' },
  { value: 'movie', label: 'Movies' },
  { value: 'tv', label: 'Series' },
];

function isSort(value: string | null): value is BrowseSort {
  return value === 'popularity' || value === 'rating' || value === 'newest' || value === 'title';
}

function SelectBox({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: Array<{ value: string; label: string }>;
}) {
  return (
    <div className="relative">
      <label className="sr-only" htmlFor={`filter-${label}`}>
        {label}
      </label>
      <select
        id={`filter-${label}`}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="h-10 cursor-pointer appearance-none rounded-full bg-ink-800 pl-4 pr-9 text-sm font-medium text-fog-100 outline-none ring-1 ring-white/10 transition hover:ring-white/20 focus:ring-mint-500/60"
      >
        {options.map((option) => (
          <option key={option.value} value={option.value} className="bg-ink-800 text-fog-100">
            {option.label}
          </option>
        ))}
      </select>
      <ChevronDown
        aria-hidden
        className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-fog-500"
      />
    </div>
  );
}

export default function BrowsePage({ presetType }: { presetType: PresetType }) {
  const [searchParams, setSearchParams] = useSearchParams();
  const genres = useMemo(() => getGenres(), []);

  const typeParam = searchParams.get('type');
  const type: FilterType =
    presetType === 'all'
      ? typeParam === 'movie' || typeParam === 'tv'
        ? typeParam
        : 'all'
      : presetType;
  const genre = searchParams.get('genre') ?? '';
  const sortParam = searchParams.get('sort');
  const sort: BrowseSort = isSort(sortParam) ? sortParam : 'popularity';
  const page = Math.max(1, Number(searchParams.get('page') ?? '1') || 1);

  const [items, setItems] = useState<Title[]>([]);
  const [result, setResult] = useState<CatalogResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [pageLoading, setPageLoading] = useState(false);

  const copy = COPY[presetType];
  usePageTitle(copy.title);

  const updateParam = (key: string, value: string | null) => {
    const next = new URLSearchParams(searchParams);
    if (value) next.set(key, value);
    else next.delete(key);
    if (key !== 'page') next.delete('page');
    setSearchParams(next, { replace: true });
  };

  const clearFilters = () => {
    setSearchParams({}, { replace: true });
  };

  const hasActiveFilters =
    genre !== '' ||
    sort !== 'popularity' ||
    page > 1 ||
    (presetType === 'all' && type !== 'all');

  useEffect(() => {
    let active = true;
    if (page === 1) setLoading(true);
    else setPageLoading(true);

    browse({ type, genre: genre || undefined, sort, page })
      .then((res) => {
        if (!active) return;
        setResult(res);
        setItems((prev) => (page === 1 ? res.items : [...prev, ...res.items]));
      })
      .catch((err) => {
        console.error('[browse] failed to load', err);
        if (active && page === 1) {
          setResult({ items: [], page: 1, totalPages: 1, totalResults: 0 });
          setItems([]);
        }
      })
      .finally(() => {
        if (!active) return;
        setLoading(false);
        setPageLoading(false);
      });

    return () => {
      active = false;
    };
  }, [type, genre, sort, page]);

  return (
    <div className="mx-auto max-w-[1400px] px-4 pb-10 pt-24 sm:px-6 sm:pt-28 lg:px-10">
      <header className="max-w-2xl">
        <p className="text-xs font-semibold uppercase tracking-[0.22em] text-mint-400">Library</p>
        <h1 className="mt-2 font-display text-3xl font-extrabold tracking-tight text-white sm:text-4xl lg:text-5xl">
          {copy.title}
        </h1>
        <p className="mt-3 text-sm leading-relaxed text-fog-400 sm:text-base">{copy.blurb}</p>
      </header>

      <div className="mt-7 flex flex-col gap-3 rounded-2xl bg-white/[0.03] p-3 ring-1 ring-white/[0.06] sm:p-4">
        {presetType === 'all' ? (
          <div className="flex w-fit items-center gap-1 rounded-full bg-ink-900/70 p-1 ring-1 ring-white/[0.06]">
            {TYPE_TABS.map((tab) => {
              const activeTab = type === tab.value;
              return (
                <button
                  key={tab.value}
                  type="button"
                  onClick={() => updateParam('type', tab.value === 'all' ? null : tab.value)}
                  aria-pressed={activeTab}
                  className={cn(
                    'rounded-full px-4 py-1.5 text-sm font-semibold transition',
                    activeTab
                      ? 'bg-mint-500 text-ink-950 shadow shadow-mint-500/25'
                      : 'text-fog-300 hover:bg-white/[0.06] hover:text-white'
                  )}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        ) : null}

        <div className="flex flex-wrap items-center gap-2 sm:gap-3">
          <SelectBox
            label="Genre"
            value={genre}
            onChange={(value) => updateParam('genre', value || null)}
            options={[
              { value: '', label: 'All genres' },
              ...genres.map((g) => ({ value: g, label: g })),
            ]}
          />
          <SelectBox
            label="Sort"
            value={sort}
            onChange={(value) => updateParam('sort', value === 'popularity' ? null : value)}
            options={SORT_OPTIONS.map((o) => ({ value: o.value, label: `Sort: ${o.label}` }))}
          />
          {hasActiveFilters ? (
            <button
              type="button"
              onClick={clearFilters}
              className="inline-flex h-10 items-center gap-1.5 rounded-full px-3.5 text-sm font-medium text-fog-400 transition hover:bg-white/[0.06] hover:text-white"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden />
              Reset
            </button>
          ) : null}
          <span className="ml-auto text-xs font-medium text-fog-500" aria-live="polite">
            {loading ? 'Loading…' : `${result?.totalResults ?? 0} title${(result?.totalResults ?? 0) === 1 ? '' : 's'}`}
          </span>
        </div>
      </div>

      <div className="mt-7">
        {loading ? (
          <div className="grid grid-cols-2 gap-x-3 gap-y-6 sm:grid-cols-3 sm:gap-x-4 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
            {Array.from({ length: 18 }).map((_, index) => (
              <div key={index}>
                <Skeleton className="aspect-[2/3] w-full" />
                <Skeleton className="mt-2 h-3.5 w-3/4 rounded-md" />
                <Skeleton className="mt-1.5 h-3 w-1/2 rounded-md" />
              </div>
            ))}
          </div>
        ) : items.length === 0 ? (
          <EmptyState
            icon={Clapperboard}
            title="Nothing matches those filters yet"
            description="Try another genre, switch the type or reset the filters to see everything in the library."
            action={
              <Button variant="primary" onClick={clearFilters}>
                <RotateCcw className="h-4 w-4" aria-hidden /> Reset filters
              </Button>
            }
            className="mt-4"
          />
        ) : (
          <>
            <div className="grid grid-cols-2 gap-x-3 gap-y-6 sm:grid-cols-3 sm:gap-x-4 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
              {items.map((title) => (
                <PosterCard key={`${title.type}-${title.id}`} title={title} />
              ))}
            </div>

            {result && page < result.totalPages ? (
              <div className="mt-10 flex justify-center">
                <Button
                  variant="secondary"
                  size="md"
                  disabled={pageLoading}
                  onClick={() => updateParam('page', String(page + 1))}
                >
                  {pageLoading ? 'Loading…' : 'Load more titles'}
                </Button>
              </div>
            ) : null}
          </>
        )}
      </div>
    </div>
  );
}
