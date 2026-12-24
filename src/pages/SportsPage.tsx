import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  Calendar,
  Flag,
  Flame,
  Globe,
  Newspaper,
  Radio,
  Shield,
  Target,
  Trophy,
} from 'lucide-react';
import {
  fetchSportsEvents,
  type MatchStatusFilter,
  type SportCategory,
  type SportEvent,
} from '../lib/sports';
import { fetchGuardianNews, type GuardianArticle } from '../lib/integrations';
import { cn, usePageTitle } from '../lib/format';
import { Skeleton } from '../components/ui/Skeleton';

function TeamBadge({ name, logo }: { name: string; logo?: string | null }) {
  const [broken, setBroken] = useState(false);
  const abbr = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0])
    .join('')
    .toUpperCase();

  if (logo && !broken) {
    return (
      <img
        src={logo}
        alt={name}
        onError={() => setBroken(true)}
        className="h-8 w-8 shrink-0 rounded-full bg-white/[0.06] object-contain p-1 ring-1 ring-white/10"
      />
    );
  }
  return (
    <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-ink-850 font-display text-[11px] font-bold text-mint-300 ring-1 ring-white/10">
      {abbr || 'TM'}
    </span>
  );
}
const SPORT_PILLS: Array<{ id: SportCategory; label: string; icon: typeof Trophy }> = [
  { id: 'Football', label: 'Football', icon: Trophy },
  { id: 'Basketball', label: 'Basketball', icon: Activity },
  { id: 'Cricket', label: 'Cricket', icon: Target },
  { id: 'Tennis', label: 'Tennis', icon: Flame },
  { id: 'Motorsport', label: 'Formula 1', icon: Flag },
  { id: 'MMA', label: 'MMA', icon: Shield },
  { id: 'All', label: 'All Sports', icon: Globe },
];

export default function SportsPage() {
  usePageTitle('Sports');
  const [sport, setSport] = useState<SportCategory>('Football');
  const [statusFilter, setStatusFilter] = useState<MatchStatusFilter>('all');
  const [events, setEvents] = useState<SportEvent[]>([]);
  const [news, setNews] = useState<GuardianArticle[]>([]);
  const [loading, setLoading] = useState(true);

  const formattedDate = useMemo(
    () =>
      new Intl.DateTimeFormat('en-US', {
        weekday: 'long',
        month: 'long',
        day: 'numeric',
      }).format(new Date()),
    []
  );

  useEffect(() => {
    let active = true;
    setLoading(true);
    void fetchSportsEvents(sport).then((list) => {
      if (!active) return;
      setEvents(list);
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [sport]);

  useEffect(() => {
    let active = true;
    void fetchGuardianNews('football OR basketball OR sports').then((items) => {
      if (active) setNews(items);
    });
    return () => {
      active = false;
    };
  }, []);

  const topLiveMatches = useMemo(() => {
    const live = events.filter((e) => e.status === 'live');
    return (live.length > 0 ? live : events).slice(0, 6);
  }, [events]);

  const filteredEvents = useMemo(() => {
    if (statusFilter === 'all') return events;
    return events.filter((e) => e.status === statusFilter);
  }, [events, statusFilter]);

  return (
    <div className="mx-auto max-w-[1400px] px-4 pb-16 pt-24 sm:px-6 sm:pt-28 lg:px-10">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="max-w-2xl">
          <h1 className="font-display text-3xl font-extrabold tracking-tight text-mint-400 sm:text-4xl">
            {sport === 'All' ? 'Sports & Live Fixtures' : `${sport} Fixtures`}
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-fog-300">
            Live fixtures, scores and official streams from top competitions.
          </p>
          <p className="mt-3 inline-flex items-center gap-2 text-sm text-fog-300">
            <Calendar className="h-4 w-4 text-mint-400" aria-hidden />
            <span>{formattedDate}</span>
          </p>
        </div>

        <Link
          to="/live-tv"
          className="inline-flex h-10 items-center gap-2 rounded-full bg-white/[0.04] px-4 text-xs font-semibold text-fog-200 ring-1 ring-white/10 transition-colors hover:bg-white/[0.09] hover:text-white"
        >
          <Radio className="h-4 w-4 text-mint-400" aria-hidden />
          <span>Live TV Channels</span>
        </Link>
      </header>

      {/* Sport pill bar */}
      <nav
        aria-label="Sport categories"
        className="hide-scrollbar mt-7 flex gap-2 overflow-x-auto pb-1"
      >
        {SPORT_PILLS.map(({ id, label, icon: Icon }) => {
          const active = sport === id;
          return (
            <button
              key={id}
              type="button"
              data-tab={id}
              onClick={() => setSport(id)}
              className={cn(
                'nf-genre-tile inline-flex shrink-0 items-center gap-2 rounded-full px-4 py-2 text-xs font-semibold ring-1 transition-colors',
                active
                  ? 'bg-mint-500/15 text-mint-300 ring-mint-400'
                  : 'bg-white/[0.03] text-fog-200 ring-white/10 hover:bg-white/[0.08] hover:text-white'
              )}
            >
              <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden />
              <span>{label}</span>
            </button>
          );
        })}
      </nav>

      {/* Status underline tabs */}
      <div className="mt-5 flex gap-6 border-b border-white/10">
        {(['all', 'live', 'upcoming', 'finished'] as MatchStatusFilter[]).map((tab) => {
          const active = statusFilter === tab;
          return (
            <button
              key={tab}
              type="button"
              onClick={() => setStatusFilter(tab)}
              className={cn(
                'relative pb-3 text-sm font-medium capitalize transition-colors',
                active ? 'text-mint-300' : 'text-fog-400 hover:text-white'
              )}
            >
              {tab}
              {active ? (
                <span className="absolute inset-x-0 bottom-0 h-0.5 rounded-full bg-mint-400" />
              ) : null}
            </button>
          );
        })}
      </div>

      {/* Top Live Matches strip */}
      {!loading && topLiveMatches.length > 0 ? (
        <section aria-label="Featured matches" className="nf-top10-rank mt-6">
          <div className="hide-scrollbar flex gap-3 overflow-x-auto pb-1">
            {topLiveMatches.map((ev, idx) => (
              <Link
                key={ev.id}
                to={`/match/${encodeURIComponent(ev.id)}`}
                state={{ event: ev }}
                className="w-64 shrink-0 rounded-2xl bg-white/[0.03] p-3.5 ring-1 ring-white/10 transition-colors hover:bg-white/[0.06] hover:ring-mint-500/45"
              >
                <div className="flex items-center justify-between text-xs">
                  <span className="font-display font-bold text-mint-400">#{idx + 1}</span>
                  <span
                    className={cn(
                      'rounded px-2 py-0.5 text-[10px] font-semibold',
                      ev.status === 'live'
                        ? 'bg-rose-500/20 text-rose-300'
                        : 'bg-white/10 text-fog-300'
                    )}
                  >
                    {ev.statusDetail}
                  </span>
                </div>
                <div className="mt-2.5 flex items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2">
                    <TeamBadge name={ev.homeTeam} logo={ev.homeLogo} />
                    <span className="truncate font-display text-xs font-semibold text-white">
                      {ev.homeTeam}
                    </span>
                  </div>
                  <span className="shrink-0 font-display text-sm font-bold text-mint-300">
                    {ev.homeScore} - {ev.awayScore}
                  </span>
                  <div className="flex min-w-0 items-center justify-end gap-2">
                    <span className="truncate font-display text-xs font-semibold text-white">
                      {ev.awayTeam}
                    </span>
                    <TeamBadge name={ev.awayTeam} logo={ev.awayLogo} />
                  </div>
                </div>
                <p className="mt-2 truncate text-xs text-fog-400">{ev.league}</p>
              </Link>
            ))}
          </div>
        </section>
      ) : null}

      {/* Main 2-column grid: Fixtures + Guardian Sports News */}
      <div className="mt-7 grid gap-8 lg:grid-cols-[minmax(0,1fr)_340px]">
        <section>
          {loading ? (
            <div className="grid gap-3 sm:grid-cols-2">
              {Array.from({ length: 6 }).map((_, i) => (
                <Skeleton key={i} className="h-24 w-full rounded-2xl" />
              ))}
            </div>
          ) : filteredEvents.length === 0 ? (
            <div className="rounded-2xl bg-white/[0.03] p-6 text-sm text-fog-400 ring-1 ring-white/10">
              No {statusFilter === 'all' ? '' : statusFilter} fixtures found for {sport}.
            </div>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              {filteredEvents.map((ev) => (
                <Link
                  key={ev.id}
                  to={`/match/${encodeURIComponent(ev.id)}`}
                  state={{ event: ev }}
                  className="flex items-center justify-between gap-3 rounded-2xl bg-white/[0.03] p-4 ring-1 ring-white/10 transition-colors hover:bg-white/[0.06] hover:ring-mint-500/45"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-medium text-mint-400">{ev.league}</p>
                    <div className="mt-2 space-y-1.5">
                      <div className="flex items-center gap-2.5">
                        <TeamBadge name={ev.homeTeam} logo={ev.homeLogo} />
                        <span className="truncate font-display text-sm font-semibold text-white">
                          {ev.homeTeam}
                        </span>
                      </div>
                      <div className="flex items-center gap-2.5">
                        <TeamBadge name={ev.awayTeam} logo={ev.awayLogo} />
                        <span className="truncate font-display text-sm font-semibold text-white">
                          {ev.awayTeam}
                        </span>
                      </div>
                    </div>
                    <p className="mt-2 text-xs text-fog-500">
                      {new Date(ev.date).toLocaleString()}
                    </p>
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="font-display text-base font-bold text-mint-300">
                      {ev.homeScore} - {ev.awayScore}
                    </p>
                    <p className="text-[11px] text-fog-400">{ev.statusDetail}</p>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </section>

        <aside>
          <div className="flex items-center justify-between gap-2 pb-3">
            <h2 className="inline-flex items-center gap-2 font-display text-sm font-semibold text-white">
              <Newspaper className="h-4 w-4 text-mint-400" aria-hidden />
              <span>Sports News</span>
            </h2>
            <span className="text-xs text-fog-500">The Guardian</span>
          </div>
          {news.length > 0 ? (
            <ul className="divide-y divide-white/[0.06] rounded-2xl bg-white/[0.02] px-4 ring-1 ring-white/10">
              {news.map((item) => (
                <li key={item.id} className="py-3">
                  <a
                    href={item.url}
                    target="_blank"
                    rel="noreferrer"
                    className="line-clamp-2 text-sm text-fog-200 transition-colors hover:text-mint-300"
                  >
                    {item.title}
                  </a>
                </li>
              ))}
            </ul>
          ) : (
            <p className="rounded-2xl bg-white/[0.02] p-4 text-xs text-fog-500 ring-1 ring-white/10">
              Configure a live Guardian API key in <code>src/config/keys.ts</code> to load headlines.
            </p>
          )}
        </aside>
      </div>
    </div>
  );
}
