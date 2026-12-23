import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import type { MediaType, WatchlistItem } from '../types';
import { track } from '../lib/analytics';
import { storage } from '../lib/storage';
import { supabase } from '../lib/supabase';
import { useAuth } from './AuthContext';
import { useToast } from './ToastContext';

interface WatchlistApi {
  items: WatchlistItem[];
  loading: boolean;
  has: (type: MediaType, id: number) => boolean;
  toggle: (item: Omit<WatchlistItem, 'addedAt'>) => Promise<void>;
  remove: (type: MediaType, id: number) => Promise<void>;
}

const WatchlistContext = createContext<WatchlistApi | null>(null);

export function useWatchlist(): WatchlistApi {
  const ctx = useContext(WatchlistContext);
  if (!ctx) throw new Error('useWatchlist must be used inside <WatchlistProvider>');
  return ctx;
}

function localKey(userId: string | undefined): string {
  return `watchlist:${userId ?? 'guest'}`;
}

interface RemoteRow {
  content_id: number;
  content_type: 'movie' | 'tv';
  title: string;
  poster_url: string | null;
  year: string | null;
  rating: number | null;
  added_at: string;
}

function fromRow(row: RemoteRow): WatchlistItem {
  return {
    type: row.content_type,
    id: Number(row.content_id),
    title: row.title,
    posterUrl: row.poster_url,
    year: row.year,
    rating: Number(row.rating ?? 0),
    addedAt: new Date(row.added_at).getTime(),
  };
}

export function WatchlistProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const { toast } = useToast();
  const remote = Boolean(supabase && user && !user.demo);

  const [items, setItems] = useState<WatchlistItem[]>([]);
  const [loading, setLoading] = useState<boolean>(false);

  // Load the list whenever the active user changes.
  useEffect(() => {
    let active = true;
    const local = storage.get<WatchlistItem[]>(localKey(user?.id), []);
    setItems(local);

    if (supabase && user && !user.demo) {
      setLoading(true);
      void supabase
        .from('watchlist')
        .select('content_id, content_type, title, poster_url, year, rating, added_at')
        .eq('user_id', user.id)
        .order('added_at', { ascending: false })
        .then(({ data, error }) => {
          if (!active) return;
          if (error) {
            console.warn('[watchlist] could not load cloud list:', error.message);
          } else if (data) {
            setItems((data as RemoteRow[]).map(fromRow));
          }
          setLoading(false);
        });
    }
    return () => {
      active = false;
    };
  }, [user]);

  const persistLocal = useCallback(
    (next: WatchlistItem[]) => {
      storage.set(localKey(user?.id), next);
    },
    [user]
  );

  const remove = useCallback<WatchlistApi['remove']>(
    async (type, id) => {
      let removed: WatchlistItem | undefined;
      setItems((prev) => {
        removed = prev.find((i) => i.type === type && i.id === id);
        const next = prev.filter((i) => !(i.type === type && i.id === id));
        persistLocal(next);
        return next;
      });

      if (remote && supabase && user) {
        const { error } = await supabase
          .from('watchlist')
          .delete()
          .eq('user_id', user.id)
          .eq('content_type', type)
          .eq('content_id', id);
        if (error) {
          toast(`Could not remove from cloud list: ${error.message}`, 'error');
          if (removed) {
            setItems((prev) => [removed as WatchlistItem, ...prev.filter((i) => !(i.type === type && i.id === id))]);
          }
          return;
        }
      }
      if (removed) {
        track('watchlist_remove', { title: removed.title, type, id });
        toast(`Removed “${removed.title}” from My List`, 'info');
      }
    },
    [persistLocal, remote, toast, user]
  );

  const toggle = useCallback<WatchlistApi['toggle']>(
    async (item) => {
      const existing = items.find((i) => i.type === item.type && i.id === item.id);
      if (existing) {
        await remove(item.type, item.id);
        return;
      }

      const nextItem: WatchlistItem = { ...item, addedAt: Date.now() };
      setItems((prev) => [nextItem, ...prev.filter((i) => !(i.type === item.type && i.id === item.id))]);
      persistLocal([nextItem, ...items]);

      if (remote && supabase && user) {
        const { error } = await supabase.from('watchlist').insert({
          user_id: user.id,
          content_id: item.id,
          content_type: item.type,
          title: item.title,
          poster_url: item.posterUrl,
          year: item.year,
          rating: item.rating,
        });
        if (error) {
          toast(`Could not save to your cloud list: ${error.message}`, 'error');
          setItems((prev) => {
            const reverted = prev.filter((i) => !(i.type === item.type && i.id === item.id));
            persistLocal(reverted);
            return reverted;
          });
          return;
        }
      }

      track('watchlist_add', { title: item.title, type: item.type, id: item.id });
      toast(`Added “${item.title}” to My List`);
    },
    [items, persistLocal, remote, remove, toast, user]
  );

  const has = useCallback(
    (type: MediaType, id: number) => items.some((i) => i.type === type && i.id === id),
    [items]
  );

  const value = useMemo<WatchlistApi>(
    () => ({ items, loading, has, toggle, remove }),
    [items, loading, has, toggle, remove]
  );

  return <WatchlistContext.Provider value={value}>{children}</WatchlistContext.Provider>;
}
