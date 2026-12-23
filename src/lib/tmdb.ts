import { env } from './env';
import type {
  BrowseSort,
  CastMember,
  CatalogQuery,
  CatalogResult,
  Episode,
  MediaType,
  SeasonInfo,
  Title,
} from '../types';

const BASE = 'https://api.themoviedb.org/3';
const IMG = 'https://image.tmdb.org/t/p';

/** TMDB genre id → friendly display name (movie + tv ids collapsed to shared names). */
export const GENRE_NAMES: Record<number, string> = {
  28: 'Action',
  12: 'Adventure',
  16: 'Animation',
  35: 'Comedy',
  80: 'Crime',
  99: 'Documentary',
  18: 'Drama',
  10751: 'Family',
  14: 'Fantasy',
  36: 'History',
  27: 'Horror',
  10402: 'Music',
  9648: 'Mystery',
  10749: 'Romance',
  878: 'Sci-Fi',
  53: 'Thriller',
  10752: 'War',
  37: 'Western',
  10759: 'Action',
  10765: 'Sci-Fi',
  10768: 'War',
  10770: 'TV Movie',
  10766: 'Soap',
  10762: 'Kids',
  10763: 'News',
  10764: 'Reality',
  10767: 'Talk',
};

/** TMDB discover genre ids */
const MOVIE_GENRE_IDS: Record<string, number> = {
  Action: 28,
  Adventure: 12,
  Animation: 16,
  Comedy: 35,
  Crime: 80,
  Documentary: 99,
  Drama: 18,
  Family: 10751,
  Fantasy: 14,
  History: 36,
  Horror: 27,
  Music: 10402,
  Mystery: 9648,
  Romance: 10749,
  'Sci-Fi': 878,
  Thriller: 53,
  War: 10752,
  Western: 37,
};

const TV_GENRE_IDS: Record<string, number> = {
  Action: 10759,
  Adventure: 10759,
  Animation: 16,
  Comedy: 35,
  Crime: 80,
  Documentary: 99,
  Drama: 18,
  Family: 10751,
  Fantasy: 14,
  History: 36,
  Horror: 27,
  Music: 10402,
  Mystery: 9648,
  Romance: 10749,
  'Sci-Fi': 10765,
  Thriller: 53,
  War: 10768,
  Western: 37,
};

interface RawItem {
  id: number;
  media_type?: string;
  title?: string;
  name?: string;
  overview?: string;
  poster_path?: string | null;
  backdrop_path?: string | null;
  release_date?: string | null;
  first_air_date?: string | null;
  genre_ids?: number[];
  genres?: Array<{ id: number; name: string }>;
  vote_average?: number;
  vote_count?: number;
  popularity?: number;
  original_language?: string;
  runtime?: number | null;
  episode_run_time?: number[];
  number_of_seasons?: number;
  number_of_episodes?: number;
  tagline?: string | null;
  status?: string | null;
  seasons?: Array<{
    season_number: number;
    name: string;
    episode_count: number;
    air_date: string | null;
  }>;
  credits?: {
    cast?: Array<{ id: number; name: string; character?: string; profile_path?: string | null }>;
  };
  videos?: {
    results?: Array<{ site?: string; type?: string; key: string }>;
  };
  external_ids?: { imdb_id?: string | null };
}

interface RawPage {
  page?: number;
  results?: RawItem[];
  total_pages?: number;
  total_results?: number;
}

/* ------------------------------------------------------------------ */
/* Fetch with in-memory TTL cache                                      */
/* ------------------------------------------------------------------ */

const TTL = 5 * 60 * 1000;
const cache = new Map<string, { ts: number; data: unknown }>();

async function get<T>(path: string, params: Record<string, string | number | undefined> = {}): Promise<T> {
  const query = new URLSearchParams({ api_key: env.tmdbKey, language: 'en-US' });
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== '') query.set(key, String(value));
  }
  const url = `${BASE}${path}?${query.toString()}`;
  const cacheKey = `${path}?${Array.from(query.entries())
    .filter(([k]) => k !== 'api_key')
    .map(([k, v]) => `${k}=${v}`)
    .join('&')}`;
  const hit = cache.get(cacheKey);
  if (hit && Date.now() - hit.ts < TTL) return hit.data as T;

  const res = await fetch(url, { headers: { Accept: 'application/json' } });
  if (!res.ok) throw new Error(`TMDB request failed (${res.status}) for ${path}`);
  const data = (await res.json()) as T;
  cache.set(cacheKey, { ts: Date.now(), data });
  return data;
}

/* ------------------------------------------------------------------ */
/* Normalisers                                                         */
/* ------------------------------------------------------------------ */

function image(path: string | null | undefined, size: string): string | null {
  return path ? `${IMG}/${size}${path}` : null;
}

function uniqGenres(names: Array<string | undefined>): string[] {
  return Array.from(new Set(names.filter((n): n is string => Boolean(n))));
}

function mapItem(raw: RawItem, typeHint?: MediaType): Title {
  const type: MediaType =
    typeHint ?? (raw.media_type === 'tv' || (!raw.title && raw.name) ? 'tv' : 'movie');
  const date = type === 'movie' ? raw.release_date : raw.first_air_date;
  const genres = raw.genres?.length
    ? uniqGenres(raw.genres.map((g) => g.name))
    : uniqGenres((raw.genre_ids ?? []).map((id) => GENRE_NAMES[id]));

  return {
    id: raw.id,
    type,
    title: (type === 'movie' ? raw.title : raw.name) || raw.title || raw.name || 'Untitled',
    overview: raw.overview ?? '',
    posterUrl: image(raw.poster_path, 'w500'),
    backdropUrl: image(raw.backdrop_path, 'w1280'),
    year: date ? date.slice(0, 4) : null,
    genres,
    rating: Math.round((raw.vote_average ?? 0) * 10) / 10,
    voteCount: raw.vote_count ?? 0,
    popularity: raw.popularity ?? 0,
    runtime: raw.runtime ?? raw.episode_run_time?.[0] ?? null,
    seasons: raw.seasons?.map<SeasonInfo>((s) => ({
      seasonNumber: s.season_number,
      name: s.name,
      episodeCount: s.episode_count,
      airDate: s.air_date,
    })),
    numberOfEpisodes: raw.number_of_episodes ?? null,
    tagline: raw.tagline || null,
    status: raw.status ?? null,
    originalLanguage: raw.original_language ?? null,
    trailerKey: null,
    cast: undefined,
    imdbId: raw.external_ids?.imdb_id ?? null,
  };
}

function mapDetail(raw: RawItem, type: MediaType): Title {
  const base = mapItem(raw, type);
  const cast: CastMember[] = (raw.credits?.cast ?? []).slice(0, 12).map((c) => ({
    id: c.id,
    name: c.name,
    character: c.character || '',
    profileUrl: image(c.profile_path, 'w185'),
  }));
  const videos = (raw.videos?.results ?? []).filter((v) => v.site === 'YouTube');
  const trailer =
    videos.find((v) => v.type === 'Trailer') ??
    videos.find((v) => v.type === 'Teaser') ??
    videos[0];
  return { ...base, cast, trailerKey: trailer?.key ?? null };
}

function mapPage(raw: RawPage, typeHint?: MediaType, keepWithoutPoster = false): CatalogResult {
  const items = (raw.results ?? [])
    .filter((r) => (typeHint ? true : r.media_type === 'movie' || r.media_type === 'tv'))
    .filter((r) => keepWithoutPoster || Boolean(r.poster_path))
    .map((r) => mapItem(r, typeHint));
  return {
    items,
    page: raw.page ?? 1,
    totalPages: Math.min(raw.total_pages ?? 1, 500),
    totalResults: raw.total_results ?? items.length,
  };
}

function sortByTitle(items: Title[]): Title[] {
  return [...items].sort((a, b) => a.title.localeCompare(b.title));
}

export function genreIdFor(name: string, type: 'movie' | 'tv'): number | undefined {
  return type === 'tv' ? TV_GENRE_IDS[name] : MOVIE_GENRE_IDS[name];
}

/* ------------------------------------------------------------------ */
/* Public API                                                          */
/* ------------------------------------------------------------------ */

export async function tmdbTrending(): Promise<Title[]> {
  const data = await get<RawPage>('/trending/all/week');
  return mapPage(data).items.slice(0, 16);
}

const LISTS: Record<string, { path: string; type: MediaType }> = {
  popularMovies: { path: '/movie/popular', type: 'movie' },
  popularSeries: { path: '/tv/popular', type: 'tv' },
  topRatedMovies: { path: '/movie/top_rated', type: 'movie' },
  topRatedSeries: { path: '/tv/top_rated', type: 'tv' },
  upcoming: { path: '/movie/upcoming', type: 'movie' },
  nowPlaying: { path: '/movie/now_playing', type: 'movie' },
};

export type TmdbListKey = keyof typeof LISTS;

export async function tmdbList(key: TmdbListKey): Promise<Title[]> {
  const config = LISTS[key];
  if (!config) return [];
  const data = await get<RawPage>(config.path, { page: 1 });
  return mapPage(data, config.type).items.slice(0, 16);
}

function sortValue(sort: BrowseSort, type: 'movie' | 'tv'): string {
  switch (sort) {
    case 'rating':
      return 'vote_average.desc';
    case 'newest':
      return type === 'movie' ? 'primary_release_date.desc' : 'first_air_date.desc';
    case 'title':
      // fetched by popularity then sorted client-side (TMDB title sort support varies)
      return 'popularity.desc';
    case 'popularity':
    default:
      return 'popularity.desc';
  }
}

export async function tmdbBrowse(query: CatalogQuery): Promise<CatalogResult> {
  const type = query.type ?? 'all';
  const sort: BrowseSort = query.sort ?? 'popularity';
  const page = Math.max(1, query.page ?? 1);
  const genre = query.genre?.trim();

  const fetchDiscover = async (kind: 'movie' | 'tv'): Promise<CatalogResult> => {
    const params: Record<string, string | number | undefined> = {
      page,
      sort_by: sortValue(sort, kind),
      include_adult: 'false',
      'vote_count.gte': sort === 'rating' ? 200 : undefined,
      with_genres: genre ? genreIdFor(genre, kind) : undefined,
    };
    const data = await get<RawPage>(`/discover/${kind}`, params);
    const result = mapPage(data, kind);
    if (sort === 'title') result.items = sortByTitle(result.items);
    return result;
  };

  if (type === 'movie' || type === 'tv') return fetchDiscover(type);

  // type === 'all': merge one page of movies + series, interleaved
  const [movies, series] = await Promise.all([fetchDiscover('movie'), fetchDiscover('tv')]);
  const merged: Title[] = [];
  const max = Math.max(movies.items.length, series.items.length);
  for (let i = 0; i < max; i++) {
    if (movies.items[i]) merged.push(movies.items[i]);
    if (series.items[i]) merged.push(series.items[i]);
  }
  return {
    items: merged,
    page,
    totalPages: Math.min(Math.max(movies.totalPages, series.totalPages), 500),
    totalResults: movies.totalResults + series.totalResults,
  };
}

export async function tmdbSearch(query: string, page = 1): Promise<CatalogResult> {
  const data = await get<RawPage>('/search/multi', {
    query,
    page,
    include_adult: 'false',
  });
  return mapPage(data);
}

export async function tmdbTitle(type: MediaType, id: number): Promise<Title | null> {
  try {
    const raw = await get<RawItem>(`/${type}/${id}`, {
      append_to_response: 'credits,videos,external_ids',
    });
    if (!raw || !raw.id) return null;
    return mapDetail(raw, type);
  } catch (err) {
    if (err instanceof Error && /\(404\)/.test(err.message)) return null;
    throw err;
  }
}

export async function tmdbSimilar(type: MediaType, id: number): Promise<Title[]> {
  const data = await get<RawPage>(`/${type}/${id}/recommendations`, { page: 1 });
  return mapPage(data, type).items.slice(0, 14);
}

export async function tmdbEpisodes(tvId: number, seasonNumber: number): Promise<Episode[]> {
  const data = await get<{ episodes?: Array<Record<string, unknown>> }>(
    `/tv/${tvId}/season/${seasonNumber}`
  );
  return (data.episodes ?? []).map((raw) => ({
    id: Number(raw.id ?? 0),
    season: Number(raw.season_number ?? seasonNumber),
    episode: Number(raw.episode_number ?? 0),
    name: String(raw.name ?? `Episode ${raw.episode_number ?? ''}`),
    overview: String(raw.overview ?? ''),
    stillUrl: image(raw.still_path as string | null | undefined, 'w300'),
    runtime: (raw.runtime as number | null | undefined) ?? null,
    airDate: (raw.air_date as string | null | undefined) ?? null,
  }));
}
