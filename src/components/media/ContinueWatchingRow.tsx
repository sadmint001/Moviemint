import { Link } from 'react-router-dom';
import { History, Play, X } from 'lucide-react';
import type { WatchProgress } from '../../types';
import { formatClock, watchHref } from '../../lib/format';
import { progressPercent, removeProgress } from '../../lib/progress';
import { Poster } from './Poster';

export function ContinueWatchingRow({ items }: { items: WatchProgress[] }) {
  if (items.length === 0) return null;

  return (
    <section aria-label="Continue watching">
      <div className="mb-3.5 flex items-center gap-2.5 px-1">
        <span aria-hidden className="grid h-7 w-7 place-items-center rounded-lg bg-mint-500/15 text-mint-300">
          <History className="h-4 w-4" />
        </span>
        <h2 className="font-display text-lg font-semibold tracking-tight text-fog-50 sm:text-xl">
          Continue watching
        </h2>
      </div>
      <div className="hide-scrollbar -mx-1 flex gap-3 overflow-x-auto px-1 pb-1 sm:gap-4">
        {items.map((item) => {
          const pct = progressPercent(item);
          const remaining = Math.max(0, (item.duration || 0) - item.currentTime);
          return (
            <div
              key={item.key}
              className="group relative w-[230px] shrink-0 sm:w-[280px]"
            >
              <Link
                to={watchHref(item.type, item.id, item.season ?? 1, item.episode ?? 1)}
                className="block overflow-hidden rounded-xl bg-ink-800 ring-1 ring-white/[0.06] transition-all duration-300 hover:-translate-y-0.5 hover:ring-mint-500/50"
                aria-label={`Resume ${item.title}`}
              >
                <div className="relative aspect-video overflow-hidden">
                  <Poster
                    title={item.title}
                    posterUrl={item.posterUrl}
                    type={item.type}
                    className="scale-110 blur-[1px] opacity-70 transition-transform duration-500 group-hover:scale-[1.16]"
                  />
                  <div aria-hidden className="absolute inset-0 bg-gradient-to-t from-ink-950 via-ink-950/35 to-ink-950/10" />
                  <div className="absolute left-3 top-3 inline-flex items-center gap-1.5 rounded-full bg-ink-950/70 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-fog-200 backdrop-blur-sm">
                    {item.type === 'tv' ? `S${item.season ?? 1} · E${item.episode ?? 1}` : 'Film'}
                  </div>
                  <div className="absolute inset-0 grid place-items-center opacity-0 transition-opacity duration-200 group-hover:opacity-100">
                    <span className="grid h-11 w-11 place-items-center rounded-full bg-mint-500 text-ink-950 shadow-xl shadow-mint-500/30">
                      <Play className="h-5 w-5 fill-current" aria-hidden />
                    </span>
                  </div>
                  <div className="absolute inset-x-3 bottom-3">
                    <p className="truncate font-display text-base font-semibold text-white">{item.title}</p>
                    <p className="mt-0.5 text-[11px] font-medium text-fog-300">
                      {formatClock(item.currentTime)} watched
                      {remaining > 0 ? ` · ${formatClock(remaining)} left` : ''}
                    </p>
                  </div>
                  <div className="absolute inset-x-0 bottom-0 h-1 bg-white/15">
                    <div className="h-full rounded-r-full bg-mint-400" style={{ width: `${pct}%` }} />
                  </div>
                </div>
              </Link>
              <button
                type="button"
                onClick={() => removeProgress(item.key)}
                aria-label={`Remove ${item.title} from continue watching`}
                title="Remove from row"
                className="absolute right-2 top-2 z-10 grid h-7 w-7 place-items-center rounded-full bg-ink-950/75 text-fog-200 ring-1 ring-white/15 backdrop-blur-sm transition hover:bg-rose-500 hover:text-white"
              >
                <X className="h-3.5 w-3.5" aria-hidden />
              </button>
            </div>
          );
        })}
      </div>
    </section>
  );
}
