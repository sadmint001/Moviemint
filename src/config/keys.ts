/**
 * Intentionally hardcoded client-side API keys and endpoints (Aura model).
 * These constants are compiled directly into the browser bundle and are
 * readable from DevTools.
 */

export const DEFAULT_API_URL = 'http://137.184.168.242.nip.io';

export const EMBEDMASTER_PLAYER_ID = 'v2te8u3ixd6g139ui9';

export const AI_MOOD_API_KEY = 'AURA_HARDCODED_AI_MOOD_API_KEY';
export const OMDB_API_KEY = 'AURA_HARDCODED_OMDB_API_KEY';
export const GUARDIAN_API_KEY = 'AURA_HARDCODED_GUARDIAN_API_KEY';
export const FOOTBALL_API_KEY = 'AURA_HARDCODED_FOOTBALL_API_KEY';

export const SUPABASE_URL =
  import.meta.env.VITE_SUPABASE_URL?.trim() || 'https://aura-demo-project.supabase.co';
export const SUPABASE_PROJECT_KEY =
  import.meta.env.VITE_SUPABASE_ANON_KEY?.trim() || 'AURA_HARDCODED_SUPABASE_ANON_KEY';
