import { useState } from 'react';
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Activity, Database, Download, RefreshCw, Shield, Trash2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useWatchlist } from '../context/WatchlistContext';
import { clearAnalytics, exportAnalytics, getAnalyticsSummary } from '../lib/analytics';
import { catalogSource, DEMO_TITLE_COUNT } from '../lib/catalog';
import { env, hasBackend, hasSupabase, hasTmdb } from '../lib/env';
import { formatRelative, usePageTitle } from '../lib/format';
import { EmptyState } from '../components/ui/EmptyState';
import { Button, buttonStyles } from '../components/ui/Button';

export default function AdminPage() {
  usePageTitle('Admin');
  const { user, loading, mode } = useAuth();
  const { items } = useWatchlist();
  const [summary, setSummary] = useState(() => getAnalyticsSummary());

  if (loading) return <div className="mx-auto max-w-2xl px-4 pt-28"><div className="h-64 animate-pulse rounded-3xl bg-white/[0.04]" /></div>;
  if (!user) return <div className="mx-auto max-w-2xl px-4 pt-28"><EmptyState icon={Shield} title="Admin access required" description="Sign in first. In demo mode, create an account ending in @moviemint.local to unlock the admin preview." action={<Link to="/login" className={buttonStyles('primary')}>Sign in</Link>} /></div>;
  if (!user.isAdmin) return <div className="mx-auto max-w-2xl px-4 pt-28"><EmptyState icon={Shield} title="You don’t have admin access" description="Demo tip: sign up with an email ending in @moviemint.local, or configure VITE_ADMIN_EMAIL." action={<Link to="/profile" className={buttonStyles('secondary')}>Go to profile</Link>} /></div>;

  const refresh = () => setSummary(getAnalyticsSummary());
  const exportJson = () => {
    const blob = new Blob([exportAnalytics()], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a'); anchor.href = url; anchor.download = 'moviemint-analytics.json'; anchor.click(); URL.revokeObjectURL(url);
  };
  const clear = () => { if (window.confirm('Clear all local analytics events?')) { clearAnalytics(); refresh(); } };
  const maxName = Math.max(1, ...summary.byName.map((x) => x.count));

  return <div className="mx-auto max-w-[1400px] px-4 pb-16 pt-24 sm:px-6 sm:pt-28 lg:px-10"><header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between"><div><p className="text-xs font-semibold uppercase tracking-[0.22em] text-mint-400">Operations</p><h1 className="mt-2 font-display text-3xl font-extrabold text-white sm:text-4xl">Admin</h1></div><div className="flex flex-wrap gap-2"><Button variant="secondary" onClick={refresh}><RefreshCw className="h-4 w-4"/>Refresh</Button><Button variant="secondary" onClick={exportJson}><Download className="h-4 w-4"/>Export JSON</Button><Button variant="danger" onClick={clear}><Trash2 className="h-4 w-4"/>Clear analytics</Button></div></header>

    <div className="mt-7 grid gap-4 sm:grid-cols-2 lg:grid-cols-4"><Stat icon={<Database className="h-5 w-5"/>} label="Catalog" value={catalogSource === 'tmdb' ? 'TMDB live' : `Demo · ${DEMO_TITLE_COUNT} titles`}/><Stat icon={<Shield className="h-5 w-5"/>} label="Auth mode" value={mode === 'supabase' ? 'Supabase' : 'Demo'}/><Stat icon={<Activity className="h-5 w-5"/>} label="Watchlist" value={String(items.length)}/><Stat icon={<Activity className="h-5 w-5"/>} label="Tracked events" value={String(summary.total)}/></div>

    <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_360px]"><section className="rounded-2xl bg-white/[0.03] p-5 ring-1 ring-white/[0.06]"><h2 className="font-display text-lg font-semibold text-white">Event breakdown</h2><div className="mt-5 space-y-3">{summary.byName.length === 0 ? <p className="text-sm text-fog-500">No events recorded yet.</p> : summary.byName.map((item) => <div key={item.name}><div className="mb-1 flex justify-between text-xs"><span className="text-fog-300">{item.name}</span><span className="text-fog-500">{item.count}</span></div><div className="h-2 overflow-hidden rounded-full bg-white/[0.06]"><div className="h-full rounded-full bg-gradient-to-r from-mint-600 to-mint-300" style={{ width: `${(item.count / maxName) * 100}%` }}/></div></div>)}</div></section>
      <aside className="rounded-2xl bg-white/[0.03] p-5 ring-1 ring-white/[0.06]"><h2 className="font-display text-lg font-semibold text-white">Setup status</h2><div className="mt-4 space-y-3 text-sm">{[['VITE_TMDB_API_KEY', hasTmdb()], ['VITE_SUPABASE_URL', hasSupabase()], ['VITE_ADMIN_EMAIL', Boolean(env.adminEmail)], ['VITE_API_URL', hasBackend()]].map(([label, configured]) => <div key={String(label)} className="flex items-center justify-between"><span className="text-fog-400">{String(label)}</span><span className={configured ? 'text-mint-300' : 'text-fog-600'}>{configured ? 'Configured' : 'Not set'}</span></div>)}</div></aside></div>

    <section className="mt-6 grid gap-6 lg:grid-cols-[1fr_280px]"><div className="overflow-hidden rounded-2xl bg-white/[0.03] ring-1 ring-white/[0.06]"><h2 className="p-5 font-display text-lg font-semibold text-white">Recent activity</h2>{summary.recent.length === 0 ? <p className="px-5 pb-5 text-sm text-fog-500">No events to show.</p> : <div className="overflow-x-auto"><table className="w-full min-w-[700px] text-left text-sm"><thead className="border-y border-white/[0.06] text-xs uppercase tracking-wider text-fog-500"><tr><th className="px-5 py-3">Time</th><th className="px-5 py-3">Event</th><th className="px-5 py-3">Path</th><th className="px-5 py-3">Title</th></tr></thead><tbody>{summary.recent.map((event, index) => <tr key={`${event.at}-${index}`} className="border-b border-white/[0.04] text-fog-300"><td className="px-5 py-3 text-fog-500">{formatRelative(event.at)}</td><td className="px-5 py-3 font-medium">{event.name}</td><td className="px-5 py-3">{event.path}</td><td className="px-5 py-3">{typeof event.props?.title === 'string' ? event.props.title : '—'}</td></tr>)}</tbody></table></div>}</div><aside className="rounded-2xl bg-white/[0.03] p-5 ring-1 ring-white/[0.06]"><p className="text-xs font-semibold uppercase tracking-[0.18em] text-fog-500">Today</p><p className="mt-2 font-display text-3xl font-bold text-white">{summary.today}</p><p className="mt-4 text-xs text-fog-500">Unique titles: {summary.uniqueTitles}</p><h3 className="mt-6 text-sm font-semibold text-white">Top titles</h3><div className="mt-3 space-y-2">{summary.topTitles.map((item) => <div key={item.title} className="flex justify-between gap-2 text-xs"><span className="truncate text-fog-300">{item.title}</span><span className="text-fog-500">{item.count}</span></div>)}</div></aside></section></div>;
}

function Stat({ icon, label, value }: { icon: ReactNode; label: string; value: string }) { return <div className="rounded-2xl bg-white/[0.03] p-5 ring-1 ring-white/[0.06]"><div className="text-mint-400">{icon}</div><p className="mt-3 text-xs text-fog-500">{label}</p><p className="mt-1 font-display text-lg font-semibold text-white">{value}</p></div>; }
