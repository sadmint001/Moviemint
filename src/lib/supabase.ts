import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { env, hasSupabase } from './env';

/**
 * Supabase client — created only when both URL and anon key are configured.
 * The anon key is safe to ship to browsers because every table is protected
 * by Row Level Security (see supabase/schema.sql).
 */
export const supabase: SupabaseClient | null = hasSupabase()
  ? createClient(env.supabaseUrl, env.supabaseAnonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: false,
      },
    })
  : null;
