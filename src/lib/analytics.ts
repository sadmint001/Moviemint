import { storage } from './storage';
import { supabase } from './supabase';

export interface AnalyticsEvent {
  name: string;
  props?: Record<string, string | number | boolean | null | undefined>;
  path: string;
  at: number;
}

const KEY = 'analytics';
const MAX_EVENTS = 600;
let queue: AnalyticsEvent[] = [];
let pendingRemote: AnalyticsEvent[] = [];
let flushTimer: number | null = null;

function persist(): void {
  storage.set(KEY, queue);
}

function flushRemote(): void {
  if (!supabase || pendingRemote.length === 0) return;
  const batch = pendingRemote.slice(0, 50);
  pendingRemote = [];
  // Best-effort, fire-and-forget. Failure must never affect the UI.
  void supabase
    .from('analytics_events')
    .insert(
      batch.map((e) => ({
        event_name: e.name,
        properties: e.props ?? {},
        page_path: e.path,
      }))
    )
    .then(({ error }) => {
      if (error) console.debug('[analytics] remote insert skipped:', error.message);
    });
}

/** Records a local analytics event (and forwards to Supabase if configured). */
export function track(
  name: string,
  props?: Record<string, string | number | boolean | null | undefined>
): void {
  const event: AnalyticsEvent = {
    name,
    props,
    path: typeof window !== 'undefined' ? window.location.pathname : '/',
    at: Date.now(),
  };
  queue = [...queue, event].slice(-MAX_EVENTS);
  persist();

  if (supabase) {
    pendingRemote.push(event);
    if (flushTimer === null) {
      flushTimer = window.setTimeout(() => {
        flushTimer = null;
        flushRemote();
      }, 2500);
    }
  }
}

export function getRawEvents(): AnalyticsEvent[] {
  return storage.get<AnalyticsEvent[]>(KEY, []);
}

export interface AnalyticsSummary {
  total: number;
  today: number;
  uniqueTitles: number;
  byName: Array<{ name: string; count: number }>;
  byDay: Array<{ day: string; count: number }>;
  topTitles: Array<{ title: string; count: number }>;
  recent: AnalyticsEvent[];
}

export function getAnalyticsSummary(): AnalyticsSummary {
  const events = getRawEvents();
  const startOfToday = new Date();
  startOfToday.setHours(0, 0, 0, 0);
  const todayMs = startOfToday.getTime();

  const nameCounts = new Map<string, number>();
  const dayCounts = new Map<string, number>();
  const titleCounts = new Map<string, number>();

  for (const e of events) {
    nameCounts.set(e.name, (nameCounts.get(e.name) ?? 0) + 1);
    const day = new Date(e.at).toISOString().slice(0, 10);
    dayCounts.set(day, (dayCounts.get(day) ?? 0) + 1);
    if (
      (e.name === 'title_view' || e.name === 'title_play' || e.name === 'watchlist_add') &&
      typeof e.props?.title === 'string'
    ) {
      titleCounts.set(e.props.title, (titleCounts.get(e.props.title) ?? 0) + 1);
    }
  }

  return {
    total: events.length,
    today: events.filter((e) => e.at >= todayMs).length,
    uniqueTitles: titleCounts.size,
    byName: Array.from(nameCounts.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count),
    byDay: Array.from(dayCounts.entries())
      .map(([day, count]) => ({ day, count }))
      .sort((a, b) => a.day.localeCompare(b.day))
      .slice(-14),
    topTitles: Array.from(titleCounts.entries())
      .map(([title, count]) => ({ title, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 8),
    recent: [...events].reverse().slice(0, 25),
  };
}

export function clearAnalytics(): void {
  queue = [];
  storage.remove(KEY);
}

export function exportAnalytics(): string {
  return JSON.stringify(getRawEvents(), null, 2);
}
