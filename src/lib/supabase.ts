import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { SUPABASE_PROJECT_KEY, SUPABASE_URL } from '../config/keys';

const isConfiguredPlaceholder =
  SUPABASE_URL === 'https://aura-demo-project.supabase.co' ||
  SUPABASE_PROJECT_KEY === 'AURA_HARDCODED_SUPABASE_ANON_KEY';

/**
 * Supabase client using hardcoded client constants from src/config/keys.ts.
 * When placeholder constants are present without real project credentials,
 * supabase remains null so local demo auth continues to work cleanly.
 */
export const supabase: SupabaseClient | null =
  !isConfiguredPlaceholder && SUPABASE_URL && SUPABASE_PROJECT_KEY
    ? createClient(SUPABASE_URL, SUPABASE_PROJECT_KEY, {
        auth: {
          persistSession: true,
          autoRefreshToken: true,
          detectSessionInUrl: false,
        },
      })
    : null;
