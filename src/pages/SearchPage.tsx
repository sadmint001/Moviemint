import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Search, SearchX, Sparkles, X } from 'lucide-react';
import type { CatalogResult, Title } from '../types';
import { browse, search } from '../lib/catalog';
import { searchByAiMood } from '../lib/integrations';
import { usePageTitle } from '../lib/format';
import { PosterCard } from '../components/media/PosterCard';
import { LiveWidgets } from '../components/widgets/LiveWidgets';
import { EmptyState } from '../components/ui/EmptyState';
import { Button } from '../components/ui/Button';
import { Skeleton } from '../components/ui/Skeleton';

export default function SearchPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const q = (searchParams.get('q') ?? '').trim();
  const [term, setTerm] = useState(q);
  const [result, setResult] = useState<CatalogResult | null>(null);
  const [popular, setPopular] = useState<Title[]>([]);
  const [loading, setLoading] = useState(false);
  const [aiMoodLoading, setAiMoodLoading] = useState(false);
  const [aiMoodTags, setAiMoodTags] = useState<string[]>([]);
  const requestId = useRef(0);

  usePageTitle(q ? `Search: ${q}` : 'Search');

  // Keep the input in sync when the URL changes (back/forward, nav search).
  useEffect(() => {
    setTerm(q);
  }, [q]);

  // Debounce typed input into the URL.
  useEffect(() => {
    const next = term.trim();
    if (next === q) return;
    const timer = window.setTimeout(() => {
      setSearchParams(next ? { q: next } : {}, { replace: true });
    }, 350);
    return () => window.clearTimeout(timer);
  }, [term, q, setSearchParams]);

  // Popular titles for the empty state.
  useEffect(() => {
    let active = true;
    browse({ type: 'all', sort: 'popularity', page: 1 })
      .then((res) => {
        if (active) setPopular(res.items.slice(0, 12));
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  // Run the search whenever q changes.
  useEffect(() => {
    if (!q) {
      setResult(null);
      setLoading(false);
      return;
    }
    const id = ++requestId.current;
    setLoading(true);
    search(q)
      .then((res) => {
        if (id !== requestId.current) return;
        setResult(res);
        setLoading(false);
      })
      .catch((err) => {
        console.error('[search] failed', err);
        if (id !== requestId.current) return;
        setResult({ items: [], page: 1, totalPages: 1, totalResults: 0 });
        setLoading(false);
      });
  }, [q]);

  const submitNow = () => {
    const next = term.trim();
    setSearchParams(next ? { q: next } : {}, { replace: true });
  };

  const clear = () => {
    setTerm('');
    setAiMoodTags([]);
    setSearchParams({}, { replace: true });
  };

  const runAiMoodSearch = async () => {
    const mood = term.trim() || 'mind-bending sci-fi';
    setAiMoodLoading(true);
    try {
      const keywords = await searchByAiMood(mood);
      setAiMoodTags(keywords);
      if (keywords[0]) {
        setTerm(keywords[0]);
        setSearchParams({ q: keywords[0] }, { replace: true });
      }
    } finally {
      setAiMoodLoading(false);
    }
  };

  const showPopular = !q;
  const items = result?.items ?? [];

  return (
    <div className="mx-auto max-w-[1400px] px-4 pb-10 pt-24 sm:px-6 sm:pt-28 lg:px-10">
      <header className="mx-auto max-w-3xl text-center">
        <p className="text-xs font-semibold uppercase tracking-[0.22em] text-mint-400">Find something great</p>
        <h1 className="mt-2 font-display text-3xl font-extrabold tracking-tight text-white sm:text-4xl lg:text-5xl">
          Search MovieMint
        </h1>
        <form
          role="search"
          onSubmit={(event) => {
            event.preventDefault();
            submitNow();
          }}
          className="relative mt-7"
        >
          <label htmlFor="search-page-input" className="sr-only">
            Search movies, series, genres or actors
          </label>
          <Search
            aria-hidden
            className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-fog-500"
          />
          <input
            id="search-page-input"
            type="search"
            autoFocus
            value={term}
            onChange={(event) => setTerm(event.target.value)}
            placeholder="Search movies, series, genres or actors…"
            autoComplete="off"
            spellCheck={false}
            className="h-14 w-full rounded-2xl bg-white/[0.05] pl-12 pr-12 text-base text-fog-50 outline-none ring-1 ring-white/10 transition placeholder:text-fog-600 focus:bg-white/[0.07] focus:ring-mint-500/50 sm:h-16 sm:text-lg"
          />
          {term ? (
            <button
              type="button"
              onClick={clear}
              aria-label="Clear search"
              className="absolute right-3 top-1/2 grid h-9 w-9 -translate-y-1/2 place-items-center rounded-full text-fog-400 transition hover:bg-white/10 hover:text-white"
            >
              <X className="h-4 w-4" aria-hidden />
            </button>
          ) : null}
        </form>
        <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => void runAiMoodSearch()}
            disabled={aiMoodLoading}
          >
            <Sparkles className="h-4 w-4 text-mint-400" />
            {aiMoodLoading ? 'Asking AI…' : 'Ask AI Mood Search'}
          </Button>
          {aiMoodTags.map((tag) => (
            <button
              key={tag}
              type="button"
              onClick={() => {
                setTerm(tag);
                setSearchParams({ q: tag }, { replace: true });
              }}
              className="rounded-full bg-white/[0.06] px-3 py-1 text-xs text-fog-200 hover:bg-mint-500/20 hover:text-mint-200"
            >
              {tag}
            </button>
          ))}
        </div>
        {q ? (
          <p className="mt-3 text-sm text-fog-500" aria-live="polite">
            {loading
              ? 'Searching…'
              : `${result?.totalResults ?? 0} result${(result?.totalResults ?? 0) === 1 ? '' : 's'} for “${q}”`}
          </p>
        ) : (
          <p className="mt-3 text-sm text-fog-500">
            Tip: search by title, genre, year, actor — or a mood like “space” or “heist”.
          </p>
        )}
      </header>

      <div className="mt-10">
        {loading ? (
          <div className="grid grid-cols-2 gap-x-3 gap-y-6 sm:grid-cols-3 sm:gap-x-4 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
            {Array.from({ length: 12 }).map((_, index) => (
              <div key={index}>
                <Skeleton className="aspect-[2/3] w-full" />
                <Skeleton className="mt-2 h-3.5 w-3/4 rounded-md" />
                <Skeleton className="mt-1.5 h-3 w-1/2 rounded-md" />
              </div>
            ))}
          </div>
        ) : showPopular ? (
          <>
            <div className="mb-4 flex items-center gap-2.5 px-1">
              <span aria-hidden className="h-4 w-1 rounded-full bg-mint-500" />
              <h2 className="font-display text-lg font-semibold tracking-tight text-fog-50 sm:text-xl">
                Popular right now
              </h2>
            </div>
            <div className="grid grid-cols-2 gap-x-3 gap-y-6 sm:grid-cols-3 sm:gap-x-4 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
              {popular.map((title) => (
                <PosterCard key={`${title.type}-${title.id}`} title={title} />
              ))}
            </div>
          </>
        ) : items.length === 0 ? (
          <EmptyState
            icon={SearchX}
            title={`No matches for “${q}”`}
            description="Check the spelling, try a shorter phrase, or search for a genre like “Sci-Fi”, “Drama” or “Comedy”."
            action={
              <Button variant="secondary" onClick={clear}>
                <X className="h-4 w-4" aria-hidden /> Clear search
              </Button>
            }
          />
        ) : (
          <div className="grid grid-cols-2 gap-x-3 gap-y-6 sm:grid-cols-3 sm:gap-x-4 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
            {items.map((title) => (
              <PosterCard key={`${title.type}-${title.id}`} title={title} />
            ))}
          </div>
        )}
      </div>
      <LiveWidgets />
    </div>
  );
}
