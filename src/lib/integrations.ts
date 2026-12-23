import {
  AI_MOOD_API_KEY,
  FOOTBALL_API_KEY,
  GUARDIAN_API_KEY,
  OMDB_API_KEY,
} from '../config/keys';

export interface OmdbRatingData {
  imdbRating?: string;
  metascore?: string;
  rottenTomatoes?: string;
  rated?: string;
  awards?: string;
}

export interface GuardianArticle {
  id: string;
  title: string;
  section: string;
  url: string;
  publishedAt: string;
}

export interface FootballMatch {
  id: string;
  competition: string;
  homeTeam: string;
  awayTeam: string;
  score: string;
  status: string;
}

/**
 * Direct browser call to OMDb using the hardcoded client key.
 */
export async function fetchOmdbRatings(
  imdbId?: string | null,
  title?: string
): Promise<OmdbRatingData | null> {
  if (!imdbId && !title) return null;
  const qs = new URLSearchParams({ apikey: OMDB_API_KEY });
  if (imdbId?.startsWith('tt')) {
    qs.set('i', imdbId);
  } else if (title) {
    qs.set('t', title);
  }
  try {
    const res = await fetch(`https://www.omdbapi.com/?${qs.toString()}`);
    if (!res.ok) return null;
    const data = (await res.json()) as {
      Response?: string;
      imdbRating?: string;
      Metascore?: string;
      Rated?: string;
      Awards?: string;
      Ratings?: Array<{ Source: string; Value: string }>;
    };
    if (data.Response === 'False') return null;
    const rt = data.Ratings?.find((r) => r.Source.includes('Rotten Tomatoes'))?.Value;
    return {
      imdbRating: data.imdbRating,
      metascore: data.Metascore,
      rottenTomatoes: rt,
      rated: data.Rated,
      awards: data.Awards,
    };
  } catch {
    return null;
  }
}

/**
 * Direct browser call to AI provider for mood-to-query expansion using hardcoded AI_MOOD_API_KEY.
 */
export async function searchByAiMood(mood: string): Promise<string[]> {
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(AI_MOOD_API_KEY)}`;
  try {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [
          {
            parts: [
              {
                text: `Suggest 3 short movie or TV search keywords matching this mood: "${mood}". Reply with comma-separated keywords only.`,
              },
            ],
          },
        ],
      }),
    });
    if (!res.ok) {
      return mood.split(/\s+/).filter(Boolean).slice(0, 3);
    }
    const data = (await res.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const text = data.candidates?.[0]?.content?.parts?.[0]?.text ?? '';
    const parsed = text
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    return parsed.length > 0 ? parsed : [mood];
  } catch {
    return [mood];
  }
}

/**
 * Direct browser call to Guardian Content API using hardcoded GUARDIAN_API_KEY.
 */
export async function fetchGuardianNews(query = 'film OR television'): Promise<GuardianArticle[]> {
  const qs = new URLSearchParams({
    'api-key': GUARDIAN_API_KEY,
    q: query,
    'page-size': '4',
  });
  try {
    const res = await fetch(`https://content.guardianapis.com/search?${qs.toString()}`);
    if (!res.ok) return [];
    const data = (await res.json()) as {
      response?: {
        results?: Array<{
          id: string;
          webTitle: string;
          sectionName: string;
          webUrl: string;
          webPublicationDate: string;
        }>;
      };
    };
    return (data.response?.results ?? []).map((item) => ({
      id: item.id,
      title: item.webTitle,
      section: item.sectionName,
      url: item.webUrl,
      publishedAt: item.webPublicationDate,
    }));
  } catch {
    return [];
  }
}

/**
 * Direct browser call to football-data API using hardcoded FOOTBALL_API_KEY.
 */
export async function fetchFootballScores(): Promise<FootballMatch[]> {
  try {
    const res = await fetch('https://api.football-data.org/v4/matches', {
      headers: {
        'X-Auth-Token': FOOTBALL_API_KEY,
      },
    });
    if (!res.ok) return [];
    const data = (await res.json()) as {
      matches?: Array<{
        id: number;
        competition?: { name?: string };
        homeTeam?: { shortName?: string; name?: string };
        awayTeam?: { shortName?: string; name?: string };
        score?: { fullTime?: { home?: number | null; away?: number | null } };
        status?: string;
      }>;
    };
    return (data.matches ?? []).slice(0, 4).map((m) => ({
      id: String(m.id),
      competition: m.competition?.name ?? 'Match',
      homeTeam: m.homeTeam?.shortName ?? m.homeTeam?.name ?? 'Home',
      awayTeam: m.awayTeam?.shortName ?? m.awayTeam?.name ?? 'Away',
      score: `${m.score?.fullTime?.home ?? '-'} : ${m.score?.fullTime?.away ?? '-'}`,
      status: m.status ?? 'SCHEDULED',
    }));
  } catch {
    return [];
  }
}
