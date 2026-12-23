import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import type { UserProfile } from '../types';
import { env } from '../lib/env';
import { storage } from '../lib/storage';
import { supabase } from '../lib/supabase';

export interface AuthResult {
  error?: string;
  needsConfirmation?: boolean;
}

interface AuthApi {
  user: UserProfile | null;
  loading: boolean;
  mode: 'supabase' | 'demo';
  signIn: (email: string, password: string) => Promise<AuthResult>;
  signUp: (name: string, email: string, password: string) => Promise<AuthResult>;
  signOut: () => Promise<void>;
}

interface DemoAccount {
  id: string;
  name: string;
  email: string;
  password: string;
  createdAt: string;
}

const AuthContext = createContext<AuthApi | null>(null);

export function useAuth(): AuthApi {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}

function resolveAdmin(email: string): boolean {
  const normalized = email.trim().toLowerCase();
  if (env.adminEmail) return normalized === env.adminEmail;
  // Demo convenience: any @moviemint.local account gets the admin preview.
  return normalized.endsWith('@moviemint.local');
}

function demoProfile(account: DemoAccount): UserProfile {
  return {
    id: account.id,
    email: account.email,
    name: account.name,
    createdAt: account.createdAt,
    isAdmin: resolveAdmin(account.email),
    demo: true,
  };
}

function fromSupabaseUser(u: {
  id: string;
  email?: string | null;
  created_at?: string;
  user_metadata?: Record<string, unknown> | null;
}): UserProfile {
  const email = u.email ?? '';
  const metaName = typeof u.user_metadata?.full_name === 'string' ? u.user_metadata.full_name : '';
  return {
    id: u.id,
    email,
    name: metaName || email.split('@')[0] || 'MovieMint user',
    createdAt: u.created_at ?? new Date().toISOString(),
    isAdmin: resolveAdmin(email),
    demo: false,
  };
}

function readAccounts(): DemoAccount[] {
  return storage.get<DemoAccount[]>('demo:accounts', []);
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const mode: 'supabase' | 'demo' = supabase ? 'supabase' : 'demo';
  const [user, setUser] = useState<UserProfile | null>(() => {
    if (supabase) return null;
    const stored = storage.get<DemoAccount | null>('demo:user', null);
    return stored ? demoProfile(stored) : null;
  });
  const [loading, setLoading] = useState<boolean>(Boolean(supabase));

  useEffect(() => {
    if (!supabase) return;
    let active = true;

    void supabase.auth.getSession().then(({ data }) => {
      if (!active) return;
      setUser(data.session?.user ? fromSupabaseUser(data.session.user) : null);
      setLoading(false);
    });

    const { data: subscription } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ? fromSupabaseUser(session.user) : null);
      setLoading(false);
    });

    return () => {
      active = false;
      subscription.subscription.unsubscribe();
    };
  }, []);

  const signIn = useCallback<AuthApi['signIn']>(
    async (email, password) => {
      const cleanEmail = email.trim().toLowerCase();
      if (!cleanEmail || !password) return { error: 'Enter your email and password.' };

      if (supabase) {
        const { error } = await supabase.auth.signInWithPassword({
          email: cleanEmail,
          password,
        });
        if (error) return { error: error.message };
        return {};
      }

      const account = readAccounts().find((a) => a.email === cleanEmail);
      if (!account) return { error: 'No demo account found for that email. Create one first.' };
      if (account.password !== password) return { error: 'Incorrect password. Try again.' };
      storage.set('demo:user', account);
      setUser(demoProfile(account));
      return {};
    },
    []
  );

  const signUp = useCallback<AuthApi['signUp']>(
    async (name, email, password) => {
      const cleanEmail = email.trim().toLowerCase();
      const cleanName = name.trim();
      if (!cleanName) return { error: 'Please enter your name.' };
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) return { error: 'Enter a valid email address.' };
      if (password.length < 6) return { error: 'Password must be at least 6 characters.' };

      if (supabase) {
        const { data, error } = await supabase.auth.signUp({
          email: cleanEmail,
          password,
          options: {
            emailRedirectTo: `${env.siteUrl}/login`,
            data: { full_name: cleanName },
          },
        });
        if (error) return { error: error.message };
        return { needsConfirmation: !data.session };
      }

      const accounts = readAccounts();
      if (accounts.some((a) => a.email === cleanEmail)) {
        return { error: 'An account with that email already exists. Sign in instead.' };
      }
      const account: DemoAccount = {
        id: `demo-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
        name: cleanName,
        email: cleanEmail,
        password,
        createdAt: new Date().toISOString(),
      };
      storage.set('demo:accounts', [...accounts, account]);
      storage.set('demo:user', account);
      setUser(demoProfile(account));
      return {};
    },
    []
  );

  const signOut = useCallback(async () => {
    if (supabase) {
      await supabase.auth.signOut();
      setUser(null);
      return;
    }
    storage.remove('demo:user');
    setUser(null);
  }, []);

  const value = useMemo<AuthApi>(
    () => ({ user, loading, mode, signIn, signUp, signOut }),
    [user, loading, mode, signIn, signUp, signOut]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
