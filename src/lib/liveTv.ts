import { env, hasBackend } from './env';
import { supabase } from './supabase';

export interface LiveChannel {
  id: string;
  name: string;
  category: string;
  country: string;
  logo: string | null;
  url: string;
}

const FALLBACK_CHANNELS: LiveChannel[] = [
  {
    id: 'dw-news',
    name: 'DW News English',
    category: 'News',
    country: 'DE',
    logo: null,
    url: 'https://dwamdstream102.akamaized.net/hls/live/2015525/dwstream102/index.m3u8',
  },
  {
    id: 'france24-en',
    name: 'France 24 English',
    category: 'News',
    country: 'FR',
    logo: null,
    url: 'https://static.france24.com/live/F24_EN_LO_HLS/live_web.m3u8',
  },
  {
    id: 'redbull-tv',
    name: 'Red Bull TV',
    category: 'Sports',
    country: 'AT',
    logo: null,
    url: 'https://rbmn-live.akamaized.net/hls/live/590964/BoRB-AT/master.m3u8',
  },
  {
    id: 'mux-bbb',
    name: 'Big Buck Bunny 24/7',
    category: 'Entertainment',
    country: 'INTL',
    logo: null,
    url: 'https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8',
  },
];

const FAV_KEY = 'moviemint:live_tv_favourites';

export function getFavouriteChannelIds(): string[] {
  try {
    const raw = localStorage.getItem(FAV_KEY);
    const parsed = raw ? (JSON.parse(raw) as unknown) : [];
    return Array.isArray(parsed) ? parsed.filter((v): v is string => typeof v === 'string') : [];
  } catch {
    return [];
  }
}

export function toggleFavouriteChannel(id: string): string[] {
  const current = new Set(getFavouriteChannelIds());
  if (current.has(id)) current.delete(id);
  else current.add(id);
  const next = Array.from(current);
  try {
    localStorage.setItem(FAV_KEY, JSON.stringify(next));
  } catch {
    // ignore quota error
  }
  return next;
}

export function buildLiveStreamUrl(rawUrl: string): string {
  if (!hasBackend()) return rawUrl;
  return `${env.apiUrl}/api/m3u8-proxy?url=${encodeURIComponent(rawUrl)}`;
}

export function encodeChannelParam(channel: LiveChannel): string {
  const json = JSON.stringify(channel);
  return btoa(unescape(encodeURIComponent(json)));
}

export function decodeChannelParam(encoded: string): LiveChannel | null {
  try {
    const json = decodeURIComponent(escape(atob(encoded)));
    const parsed = JSON.parse(json) as Partial<LiveChannel>;
    if (!parsed.name || !parsed.url) return null;
    return {
      id: parsed.id || 'channel',
      name: parsed.name,
      category: parsed.category || 'General',
      country: parsed.country || 'INTL',
      logo: parsed.logo ?? null,
      url: parsed.url,
    };
  } catch {
    return null;
  }
}

function parseM3uText(text: string, limit = 120): LiveChannel[] {
  const list: LiveChannel[] = [];
  const lines = text.split(/\r?\n/);
  let current: { name: string; category: string; country: string; logo: string | null } | null = null;
  for (const raw of lines) {
    const line = raw.trim();
    if (!line) continue;
    if (line.startsWith('#EXTINF:')) {
      const name = line.split(',').pop()?.trim() || 'Live Channel';
      const groupMatch = line.match(/group-title="([^"]*)"/i);
      const logoMatch = line.match(/tvg-logo="([^"]*)"/i);
      const countryMatch = line.match(/tvg-country="([^"]*)"/i);
      current = {
        name,
        category: groupMatch?.[1]?.split(';')[0]?.trim() || 'General',
        country: countryMatch?.[1]?.trim() || 'INTL',
        logo: logoMatch?.[1]?.trim() || null,
      };
    } else if (!line.startsWith('#') && /^https?:\/\//i.test(line) && current) {
      list.push({
        id: `m3u-${list.length + 1}`,
        name: current.name,
        category: current.category,
        country: current.country,
        logo: current.logo,
        url: line,
      });
      current = null;
      if (list.length >= limit) break;
    }
  }
  return list;
}

export async function fetchLiveChannels(): Promise<LiveChannel[]> {
  // 1. Try optional Supabase live_tv_cache
  if (supabase) {
    try {
      const { data } = await supabase
        .from('live_tv_cache')
        .select('channels')
        .limit(1)
        .maybeSingle();
      if (data && Array.isArray((data as { channels?: unknown }).channels)) {
        const cached = (data as { channels: LiveChannel[] }).channels;
        if (cached.length > 0) return cached;
      }
    } catch {
      // fall through
    }
  }

  // 2. Try owned backend /api/live-tv/channels
  if (hasBackend()) {
    try {
      const res = await fetch(`${env.apiUrl}/api/live-tv/channels`);
      if (res.ok) {
        const data = (await res.json()) as { channels?: LiveChannel[] };
        if (Array.isArray(data.channels) && data.channels.length > 0) {
          return data.channels;
        }
      }
    } catch {
      // fall through
    }
  }

  // 3. Direct Free-TV / iptv-org fallback
  const merged: LiveChannel[] = [];
  for (const url of [
    'https://raw.githubusercontent.com/Free-TV/IPTV/master/playlist.m3u8',
    'https://iptv-org.github.io/iptv/categories/news.m3u',
    'https://iptv-org.github.io/iptv/categories/sports.m3u',
    'https://iptv-org.github.io/iptv/categories/movies.m3u',
    'https://iptv-org.github.io/iptv/index.m3u',
  ]) {
    if (merged.length >= 300) break;
    try {
      const res = await fetch(url);
      if (res.ok) {
        const parsed = parseM3uText(await res.text(), 300 - merged.length);
        for (const ch of parsed) {
          if (!merged.some((m) => m.url === ch.url)) merged.push(ch);
        }
      }
    } catch {
      // try next
    }
  }
  if (merged.length > 0) return merged;

  return FALLBACK_CHANNELS;
}
