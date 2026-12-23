export type MediaType = 'movie' | 'tv';

export interface CastMember {
  id: number;
  name: string;
  character: string;
  profileUrl: string | null;
}

export interface SeasonInfo {
  seasonNumber: number;
  name: string;
  episodeCount: number;
  airDate: string | null;
}

export interface Episode {
  id: number;
  season: number;
  episode: number;
  name: string;
  overview: string;
  stillUrl: string | null;
  runtime: number | null;
  airDate: string | null;
}

export interface Title {
  id: number;
  type: MediaType;
  title: string;
  overview: string;
  posterUrl: string | null;
  backdropUrl: string | null;
  year: string | null;
  genres: string[];
  rating: number;
  voteCount: number;
  popularity: number;
  runtime?: number | null;
  seasons?: SeasonInfo[];
  numberOfEpisodes?: number | null;
  tagline?: string | null;
  status?: string | null;
  originalLanguage?: string | null;
  trailerKey?: string | null;
  cast?: CastMember[];
  imdbId?: string | null;
  /** Demo-only flags */
  featured?: boolean;
}

export type BrowseSort = 'popularity' | 'rating' | 'newest' | 'title';

export interface CatalogQuery {
  type?: MediaType | 'all';
  genre?: string;
  sort?: BrowseSort;
  page?: number;
}

export interface CatalogResult {
  items: Title[];
  page: number;
  totalPages: number;
  totalResults: number;
}

export type CatalogSource = 'tmdb' | 'demo';

export interface WatchlistItem {
  type: MediaType;
  id: number;
  title: string;
  posterUrl: string | null;
  year: string | null;
  rating: number;
  addedAt: number;
}

export interface UserProfile {
  id: string;
  email: string;
  name: string;
  createdAt: string;
  isAdmin: boolean;
  demo?: boolean;
}

export interface WatchProgress {
  key: string;
  type: MediaType;
  id: number;
  title: string;
  posterUrl: string | null;
  season?: number | null;
  episode?: number | null;
  currentTime: number;
  duration: number;
  updatedAt: number;
}

export interface PlaybackSource {
  id: string;
  label: string;
  kind: 'hls' | 'mp4' | 'embed';
  url: string;
  quality?: string;
  note?: string;
}

export interface SubtitleTrack {
  id: string;
  label: string;
  language: string;
  source: 'local' | 'opensubtitles' | string;
  url: string;
}
