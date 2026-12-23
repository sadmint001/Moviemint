import { DEFAULT_API_URL, SUPABASE_PROJECT_KEY, SUPABASE_URL } from '../config/keys';

const read = (value: string | undefined): string => (value ?? '').trim();

const fallbackHls = 'https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8';

export const env = {
  siteName: read(import.meta.env.VITE_SITE_NAME) || 'MovieMint',
  siteUrl: (read(import.meta.env.VITE_SITE_URL) || (typeof window !== 'undefined' ? window.location.origin : '')).replace(/\/+$/, ''),
  tmdbKey: read(import.meta.env.VITE_TMDB_API_KEY),
  apiUrl: (read(import.meta.env.VITE_API_URL) || DEFAULT_API_URL).replace(/\/+$/, ''),
  demoHlsUrl: read(import.meta.env.VITE_DEMO_HLS_URL) || fallbackHls,
  supabaseUrl: read(import.meta.env.VITE_SUPABASE_URL) || SUPABASE_URL,
  supabaseAnonKey: read(import.meta.env.VITE_SUPABASE_ANON_KEY) || SUPABASE_PROJECT_KEY,
  adminEmail: read(import.meta.env.VITE_ADMIN_EMAIL).toLowerCase(),
} as const;

export const hasTmdb = (): boolean => env.tmdbKey.length > 0;
export const hasSupabase = (): boolean => Boolean(env.supabaseUrl && env.supabaseAnonKey);
export const hasBackend = (): boolean => env.apiUrl.length > 0;
