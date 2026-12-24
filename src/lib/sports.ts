import { env, hasBackend } from './env';
import { supabase } from './supabase';

export type SportCategory =
  | 'All'
  | 'Football'
  | 'Basketball'
  | 'Cricket'
  | 'Tennis'
  | 'Motorsport'
  | 'MMA';

export type MatchStatusFilter = 'all' | 'live' | 'upcoming' | 'finished';

export interface SportEvent {
  id: string;
  sport: string;
  league: string;
  name: string;
  homeTeam: string;
  awayTeam: string;
  homeLogo?: string | null;
  awayLogo?: string | null;
  homeScore: string;
  awayScore: string;
  status: 'live' | 'upcoming' | 'finished';
  statusDetail: string;
  date: string;
  source: 'espn' | 'thesportsdb' | 'supabase';
  streamUrl?: string;
}

export const SPORT_CATEGORIES: SportCategory[] = [
  'All',
  'Football',
  'Basketball',
  'Cricket',
  'Tennis',
  'Motorsport',
  'MMA',
];

export const OFFICIAL_BROADCASTERS = [
  { name: 'ESPN Watch', url: 'https://www.espn.com/watch/' },
  { name: 'BBC Sport', url: 'https://www.bbc.co.uk/sport' },
  { name: 'Sky Sports', url: 'https://www.skysports.com/' },
  { name: 'DAZN', url: 'https://www.dazn.com/' },
  { name: 'Prime Video', url: 'https://www.primevideo.com/' },
  { name: 'Paramount+', url: 'https://www.paramountplus.com/' },
  { name: 'Peacock', url: 'https://www.peacocktv.com/' },
  { name: 'beIN Sports', url: 'https://www.beinsports.com/' },
  { name: 'Apple TV', url: 'https://tv.apple.com/' },
  { name: 'UFC Fight Pass', url: 'https://ufcfightpass.com/' },
  { name: 'LiveSoccerTV', url: 'https://www.livesoccertv.com/' },
] as const;

export async function fetchSportsEvents(sport: SportCategory = 'All'): Promise<SportEvent[]> {
  const results: SportEvent[] = [];

  // 1. Optional Supabase sports_football_cache
  if (supabase && (sport === 'All' || sport === 'Football')) {
    try {
      const { data } = await supabase
        .from('sports_football_cache')
        .select('matches')
        .eq('id', 'football')
        .maybeSingle();
      const matches = (data as { matches?: Array<Record<string, unknown>> } | null)?.matches;
      if (Array.isArray(matches)) {
        for (const [idx, m] of matches.slice(0, 10).entries()) {
          results.push({
            id: String(m.id ?? `sb-${idx}`),
            sport: 'Football',
            league: String(m.league ?? 'Football'),
            name: String(m.name ?? `${m.homeTeam ?? 'Home'} vs ${m.awayTeam ?? 'Away'}`),
            homeTeam: String(m.homeTeam ?? 'Home'),
            awayTeam: String(m.awayTeam ?? 'Away'),
            homeLogo: typeof m.homeLogo === 'string' ? m.homeLogo : null,
            awayLogo: typeof m.awayLogo === 'string' ? m.awayLogo : null,
            homeScore: String(m.homeScore ?? '-'),
            awayScore: String(m.awayScore ?? '-'),
            status:
              m.status === 'live' || m.status === 'finished' ? m.status : 'upcoming',
            statusDetail: String(m.statusDetail ?? 'Scheduled'),
            date: String(m.date ?? new Date().toISOString()),
            source: 'supabase',
            streamUrl: typeof m.streamUrl === 'string' ? m.streamUrl : undefined,
          });
        }
      }
    } catch {
      // fall through
    }
  }

  // 2. Owned backend /api/sports/events (proxies ESPN + TheSportsDB without CORS errors)
  if (hasBackend()) {
    try {
      const res = await fetch(
        `${env.apiUrl}/api/sports/events?sport=${encodeURIComponent(sport)}`
      );
      if (res.ok) {
        const data = (await res.json()) as { events?: SportEvent[] };
        if (Array.isArray(data.events) && data.events.length > 0) {
          for (const ev of data.events) {
            if (!results.some((r) => r.id === ev.id)) {
              results.push(ev);
            }
          }
          return results;
        }
      }
    } catch {
      // fall through to direct ESPN
    }
  }

  // 3. Direct browser ESPN fallback
  try {
    const res = await fetch(
      'https://site.api.espn.com/apis/site/v2/sports/soccer/eng.1/scoreboard'
    );
    if (res.ok) {
      const data = (await res.json()) as {
        leagues?: Array<{ name?: string }>;
        events?: Array<{
          id: string;
          name: string;
          date: string;
          status?: { type?: { state?: string; shortDetail?: string } };
          competitions?: Array<{
            competitors?: Array<{
              homeAway?: string;
              score?: string;
              team?: {
                shortDisplayName?: string;
                displayName?: string;
                logo?: string;
              };
            }>;
          }>;
        }>;
      };
      const league = data.leagues?.[0]?.name ?? 'Premier League';
      for (const ev of (data.events ?? []).slice(0, 10)) {
        const comps = ev.competitions?.[0]?.competitors ?? [];
        const home = comps.find((c) => c.homeAway === 'home') ?? comps[0];
        const away = comps.find((c) => c.homeAway === 'away') ?? comps[1];
        const state = ev.status?.type?.state ?? 'pre';
        results.push({
          id: ev.id,
          sport: 'Football',
          league,
          name: ev.name,
          homeTeam: home?.team?.shortDisplayName ?? home?.team?.displayName ?? 'Home',
          awayTeam: away?.team?.shortDisplayName ?? away?.team?.displayName ?? 'Away',
          homeLogo: home?.team?.logo ?? null,
          awayLogo: away?.team?.logo ?? null,
          homeScore: home?.score ?? '-',
          awayScore: away?.score ?? '-',
          status: state === 'in' ? 'live' : state === 'post' ? 'finished' : 'upcoming',
          statusDetail: ev.status?.type?.shortDetail ?? 'Scheduled',
          date: ev.date,
          source: 'espn',
        });
      }
    }
  } catch {
    // ignore
  }

  return results;
}
