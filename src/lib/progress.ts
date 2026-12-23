import { useEffect, useState } from 'react';
import type { MediaType, WatchProgress } from '../types';
import { storage } from './storage';

const KEY = 'progress';
const EVT = 'moviemint:progress-changed';
const MIN_SAVE_SECONDS = 15;

function loadAll(): WatchProgress[] {
  return storage.get<WatchProgress[]>(KEY, []);
}

function notify(): void {
  window.dispatchEvent(new Event(EVT));
}

export function progressKey(
  type: MediaType,
  id: number,
  season?: number | null,
  episode?: number | null
): string {
  return type === 'tv' ? `tv:${id}:s${season ?? 1}:e${episode ?? 1}` : `movie:${id}`;
}

export function getProgress(
  type: MediaType,
  id: number,
  season?: number | null,
  episode?: number | null
): WatchProgress | null {
  const key = progressKey(type, id, season, episode);
  return loadAll().find((p) => p.key === key) ?? null;
}

export function saveProgress(entry: WatchProgress): void {
  if (!Number.isFinite(entry.currentTime) || entry.currentTime < 2) return;
  if (entry.duration > 0 && entry.duration - entry.currentTime < MIN_SAVE_SECONDS) {
    // Finished — remove so it does not linger in "Continue watching".
    removeProgress(entry.key);
    return;
  }
  const rest = loadAll().filter((p) => p.key !== entry.key);
  const next = [entry, ...rest].sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 60);
  storage.set(KEY, next);
  notify();
}

export function removeProgress(key: string): void {
  const next = loadAll().filter((p) => p.key !== key);
  storage.set(KEY, next);
  notify();
}

export function clearProgress(): void {
  storage.remove(KEY);
  notify();
}

export function useContinueWatching(): WatchProgress[] {
  const [items, setItems] = useState<WatchProgress[]>(() => loadAll());
  useEffect(() => {
    const refresh = () => setItems(loadAll());
    window.addEventListener(EVT, refresh);
    window.addEventListener('storage', refresh);
    return () => {
      window.removeEventListener(EVT, refresh);
      window.removeEventListener('storage', refresh);
    };
  }, []);
  return items.filter((p) => p.duration === 0 || p.currentTime < p.duration - MIN_SAVE_SECONDS);
}

export function progressPercent(p: WatchProgress): number {
  if (!p.duration || p.duration <= 0) return 0;
  return Math.min(100, Math.max(0, (p.currentTime / p.duration) * 100));
}

export function countWatched(): number {
  return loadAll().filter((p) => p.currentTime > 60).length;
}

export function getWatchStats(): { minutes: number; started: number } {
  const all = loadAll();
  const seconds = all.reduce(
    (sum, p) => sum + (p.duration > 0 ? Math.min(p.currentTime, p.duration) : p.currentTime),
    0
  );
  return { minutes: Math.round(seconds / 60), started: all.length };
}
