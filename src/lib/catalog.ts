import type {
  BrowseSort,
  CatalogQuery,
  CatalogResult,
  CatalogSource,
  Episode,
  MediaType,
  Title,
} from '../types';
import { DEMO_GENRES, DEMO_TITLES, findDemoTitle, getDemoEpisodes } from './demoData';
import { hasTmdb } from './env';
import * as tmdb from './tmdb';

/** 'tmdb' when VITE_TMDB_API_KEY is configured, otherwise the bundled demo catalog. */
export const catalogSource: CatalogSource = hasTmdb() ? 'tmdb' : 'demo';
export const getCatalogSource = (): CatalogSource => catalogSource;

/* ------------------------------------------------------------------ */
/* Demo catalog implementation                                         */
/* ------------------------------------------------------------------ */

const SORTERS: Record<BrowseSort, (a: Title, b: Title) => number> = {
  popularity: (a, b) => b.popularity - a.popularity,
  rating: (a, b) => b.rating - a.rating || b.voteCount - a.voteCount,
  newest: (a, b) => Number(b.year ?? 0) - Number(a.year ?? 0) || b.popularity - a.popularity,
  title: (a, b) => a.title.localeCompare(b.title),
};

function demoHero(): Title[] {
  const featured = DEMO_TITLES.filter((t) => t.featured).sort(SORTERS.popularity);
  if (featured.length >= 3) return featured.slice(0, 4);
  return [...DEMO_TITLES].sort(SORTERS.popularity).slice(0, 4);
}

function demoBrowse(query: CatalogQuery = {}): CatalogResult {
  const { type = 'all', genre, sort = 'popularity', page = 1 } = query;
  const pageSize = 24;
  let items = DEMO_TITLES.filter((t) => (type === 'all' ? true : t.type === type));
  if (genre) items = items.filter((t) => t.genres.includes(genre));
  items = [...items].sort(SORTERS[sort]);
  const totalResults = items.length;
  const totalPages = Math.max(1, Math.ceil(totalResults / pageSize));
  const safePage = Math.min(Math.max(1, page), totalPages);
  return {
    items: items.slice((safePage - 1) * pageSize, safePage * pageSize),
    page: safePage,
    totalPages,
    totalResults,
  };
}

function demoSearch(query: string): CatalogResult {
  const q = query.trim().toLowerCase();
  if (!q) return { items: [], page: 1, totalPages: 1, totalResults: 0 };
  const terms = q.split(/\s+/).filter(Boolean);
  const scored = DEMO_TITLES.map((t) => {
    const title = t.title.toLowerCase();
    let score = 0;
    if (title === q) score += 20;
    if (title.startsWith(q)) score += 10;
    if (title.includes(q)) score += 6;
    for (const term of terms) {
      if (title.includes(term)) score += 4;
      if (t.genres.some((g) => g.toLowerCase().includes(term))) score += 3;
      if (t.overview.toLowerCase().includes(term)) score += 1;
      if ((t.year ?? '').includes(term)) score += 1;
      for (const c of t.cast ?? []) {
        if (c.name.toLowerCase().includes(term)) score += 2;
      }
    }
    return { t, score };
  })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score || b.t.popularity - a.t.popularity)
    .map((x) => x.t);
  return {
    items: scored,
    page: 1,
    totalPages: 1,
    totalResults: scored.length,
  };
}

function demoSimilar(type: MediaType, id: number): Title[] {
  const current = findDemoTitle(type, id);
  if (!current) return [];
  return DEMO_TITLES.filter((t) => !(t.type === type && t.id === id))
    .map((t) => {
      const shared = t.genres.filter((g) => current.genres.includes(g)).length;
      const score = shared * 3 + (t.type === type ? 2 : 0) + t.popularity / 100;
      return { t, score };
    })
    .filter((x) => x.score > 2)
    .sort((a, b) => b.score - a.score)
    .slice(0, 14)
    .map((x) => x.t);
}

/* ------------------------------------------------------------------ */
/* Home data                                                           */
/* ------------------------------------------------------------------ */

export interface HomeData {
  hero: Title[];
  trending: Title[];
  popularMovies: Title[];
  popularSeries: Title[];
  topRated: Title[];
  fresh: Title[];
}

function demoHomeData(): HomeData {
  const byPop = [...DEMO_TITLES].sort(SORTERS.popularity);
  const movies = DEMO_TITLES.filter((t) => t.type === 'movie');
  const series = DEMO_TITLES.filter((t) => t.type === 'tv');
  const interleave = (a: Title[], b: Title[], limit: number): Title[] => {
    const out: Title[] = [];
    for (let i = 0; i < Math.max(a.length, b.length) && out.length < limit; i++) {
      if (a[i]) out.push(a[i]);
      if (b[i] && out.length < limit) out.push(b[i]);
    }
    return out;
  };
  return {
    hero: demoHero(),
    trending: byPop.slice(0, 16),
    popularMovies: [...movies].sort(SORTERS.popularity).slice(0, 16),
    popularSeries: [...series].sort(SORTERS.popularity).slice(0, 16),
    topRated: interleave(
      [...movies].sort(SORTERS.rating).slice(0, 10),
      [...series].sort(SORTERS.rating).slice(0, 10),
      16
    ),
    fresh: [...DEMO_TITLES].sort(SORTERS.newest).slice(0, 16),
  };
}

export async function getHomeData(): Promise<HomeData> {
  if (catalogSource !== 'tmdb') return demoHomeData();
  try {
    const [trending, popularMovies, popularSeries, topMovies, topSeries, upcoming] =
      await Promise.all([
        tmdb.tmdbTrending(),
        tmdb.tmdbList('popularMovies'),
        tmdb.tmdbList('popularSeries'),
        tmdb.tmdbList('topRatedMovies'),
        tmdb.tmdbList('topRatedSeries'),
        tmdb.tmdbList('upcoming'),
      ]);
    const mixed: Title[] = [];
    for (let i = 0; i < Math.max(topMovies.length, topSeries.length); i++) {
      if (topMovies[i]) mixed.push(topMovies[i]);
      if (topSeries[i]) mixed.push(topSeries[i]);
    }
    const heroPool = [...trending].filter((t) => t.backdropUrl);
    const hero = (heroPool.length >= 3 ? heroPool : trending).slice(0, 5);
    return {
      hero,
      trending,
      popularMovies,
      popularSeries,
      topRated: mixed.slice(0, 16),
      fresh: upcoming,
    };
  } catch (err) {
    console.warn('[catalog] TMDB home request failed — showing demo data instead.', err);
    return demoHomeData();
  }
}

/* ------------------------------------------------------------------ */
/* Unified catalog API                                                 */
/* ------------------------------------------------------------------ */

export async function browse(query: CatalogQuery = {}): Promise<CatalogResult> {
  if (catalogSource === 'tmdb') {
    try {
      return await tmdb.tmdbBrowse(query);
    } catch (err) {
      console.warn('[catalog] TMDB browse failed — showing demo data instead.', err);
    }
  }
  return demoBrowse(query);
}

export async function search(query: string, page = 1): Promise<CatalogResult> {
  const q = query.trim();
  if (!q) return { items: [], page: 1, totalPages: 1, totalResults: 0 };
  if (catalogSource === 'tmdb') {
    try {
      return await tmdb.tmdbSearch(q, page);
    } catch (err) {
      console.warn('[catalog] TMDB search failed — searching demo data instead.', err);
    }
  }
  return demoSearch(q);
}

export async function getTitle(type: MediaType, id: number): Promise<Title | null> {
  if (!Number.isFinite(id)) return null;
  if (catalogSource === 'tmdb') {
    const title = await tmdb.tmdbTitle(type, id);
    if (title) return title;
  }
  return findDemoTitle(type, id) ?? null;
}

export async function getSimilar(type: MediaType, id: number): Promise<Title[]> {
  if (catalogSource === 'tmdb') {
    try {
      const similar = await tmdb.tmdbSimilar(type, id);
      if (similar.length > 0) return similar;
    } catch (err) {
      console.warn('[catalog] TMDB similar failed — using demo similarities.', err);
    }
  }
  return demoSimilar(type, id);
}

export async function getEpisodes(type: MediaType, id: number, season: number): Promise<Episode[]> {
  if (type !== 'tv') return [];
  if (catalogSource === 'tmdb' && !findDemoTitle('tv', id)) {
    try {
      return await tmdb.tmdbEpisodes(id, season);
    } catch (err) {
      console.warn('[catalog] TMDB episodes request failed.', err);
      return [];
    }
  }
  return getDemoEpisodes(id, season);
}

const DEMO_GENRE_LIST = DEMO_GENRES;

export function getGenres(): string[] {
  if (catalogSource === 'tmdb') {
    return [
      'Action',
      'Adventure',
      'Animation',
      'Comedy',
      'Crime',
      'Documentary',
      'Drama',
      'Family',
      'Fantasy',
      'History',
      'Horror',
      'Music',
      'Mystery',
      'Romance',
      'Sci-Fi',
      'Thriller',
      'War',
      'Western',
    ];
  }
  return DEMO_GENRE_LIST;
}

/** Total number of titles available in demo mode (used by Admin). */
export const DEMO_TITLE_COUNT = DEMO_TITLES.length;
