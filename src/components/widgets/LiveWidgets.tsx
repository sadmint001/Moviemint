import { useEffect, useState } from 'react';
import { Newspaper, Trophy } from 'lucide-react';
import {
  fetchFootballScores,
  fetchGuardianNews,
  type FootballMatch,
  type GuardianArticle,
} from '../../lib/integrations';

export function LiveWidgets() {
  const [articles, setArticles] = useState<GuardianArticle[]>([]);
  const [matches, setMatches] = useState<FootballMatch[]>([]);

  useEffect(() => {
    let active = true;
    void fetchGuardianNews().then((items) => {
      if (active) setArticles(items);
    });
    void fetchFootballScores().then((items) => {
      if (active) setMatches(items);
    });
    return () => {
      active = false;
    };
  }, []);

  return (
    <section className="mx-auto mt-10 max-w-[1400px] px-4 sm:px-6 lg:px-10">
      <div className="grid gap-4 md:grid-cols-2">
        <div className="rounded-2xl bg-white/[0.03] p-4 ring-1 ring-white/[0.06]">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.18em] text-mint-400">
            <Newspaper className="h-4 w-4" />
            Guardian Film &amp; TV News
          </div>
          {articles.length > 0 ? (
            <ul className="mt-3 space-y-2 text-sm">
              {articles.map((article) => (
                <li key={article.id}>
                  <a
                    href={article.url}
                    target="_blank"
                    rel="noreferrer"
                    className="line-clamp-1 text-fog-200 hover:text-mint-300"
                  >
                    {article.title}
                  </a>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-3 text-xs text-fog-500">
              Configure a live Guardian API key in <code>src/config/keys.ts</code> to load headlines.
            </p>
          )}
        </div>

        <div className="rounded-2xl bg-white/[0.03] p-4 ring-1 ring-white/[0.06]">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.18em] text-mint-400">
            <Trophy className="h-4 w-4" />
            Live Football Scores
          </div>
          {matches.length > 0 ? (
            <ul className="mt-3 space-y-2 text-sm">
              {matches.map((match) => (
                <li key={match.id} className="flex items-center justify-between text-fog-200">
                  <span className="truncate">
                    {match.homeTeam} vs {match.awayTeam}
                  </span>
                  <span className="font-semibold text-mint-300">{match.score}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-3 text-xs text-fog-500">
              Configure a live Football API key in <code>src/config/keys.ts</code> to load scores.
            </p>
          )}
        </div>
      </div>
    </section>
  );
}
