import { Link, useNavigate } from 'react-router-dom';
import { Bookmark, Clock3, LogOut, Play, Shield, UserRound } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useWatchlist } from '../context/WatchlistContext';
import { getWatchStats, useContinueWatching } from '../lib/progress';
import { formatDate, initials, usePageTitle } from '../lib/format';
import { ContinueWatchingRow } from '../components/media/ContinueWatchingRow';
import { EmptyState } from '../components/ui/EmptyState';
import { buttonStyles } from '../components/ui/Button';

export default function ProfilePage() {
  usePageTitle('Profile');
  const { user, loading, signOut } = useAuth();
  const { items } = useWatchlist();
  const continueWatching = useContinueWatching();
  const navigate = useNavigate();
  if (loading) return <div className="mx-auto max-w-2xl px-4 pt-28"><div className="h-64 animate-pulse rounded-3xl bg-white/[0.04]" /></div>;
  if (!user) return <div className="mx-auto max-w-2xl px-4 pt-28"><EmptyState icon={UserRound} title="Sign in to view your profile" description="Your list and viewing activity live with your account." action={<Link to="/login" className={buttonStyles('primary')}>Sign in</Link>} /></div>;
  const stats = getWatchStats();
  const signOutAndLeave = () => { void signOut().then(() => navigate('/')); };

  return <div className="mx-auto max-w-[1400px] px-4 pb-16 pt-24 sm:px-6 sm:pt-28 lg:px-10"><section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-ink-800 to-ink-950 p-6 ring-1 ring-white/[0.07] sm:p-8"><div className="flex flex-col gap-6 sm:flex-row sm:items-center"><div className="min-w-0"><h1 className="truncate font-display text-3xl font-bold text-white">{user.name}</h1><p className="mt-1 truncate text-sm text-fog-400">{user.email}</p><div className="mt-3 flex flex-wrap gap-2"><span className="rounded-full bg-white/[0.07] px-3 py-1 text-xs font-semibold text-fog-200">{user.demo ? 'Demo account' : 'Supabase account'}</span>{user.isAdmin ? <span className="inline-flex items-center gap-1 rounded-full bg-mint-500/15 px-3 py-1 text-xs font-semibold text-mint-300"><Shield className="h-3.5 w-3.5"/>Admin</span> : null}<span className="rounded-full bg-white/[0.07] px-3 py-1 text-xs text-fog-400">Member since {formatDate(user.createdAt)}</span></div></div></div></section>

    <div className="mt-6 grid gap-4 sm:grid-cols-3"><div className="rounded-2xl bg-white/[0.03] p-5 ring-1 ring-white/[0.06]"><Bookmark className="h-5 w-5 text-mint-400"/><p className="mt-3 font-display text-3xl font-bold text-white">{items.length}</p><p className="text-xs text-fog-500">Titles in My List</p></div><div className="rounded-2xl bg-white/[0.03] p-5 ring-1 ring-white/[0.06]"><Clock3 className="h-5 w-5 text-mint-400"/><p className="mt-3 font-display text-3xl font-bold text-white">{stats.minutes}</p><p className="text-xs text-fog-500">Minutes watched</p></div><div className="rounded-2xl bg-white/[0.03] p-5 ring-1 ring-white/[0.06]"><Play className="h-5 w-5 fill-current text-mint-400" /><p className="mt-3 font-display text-3xl font-bold text-white">{stats.started}</p><p className="text-xs text-fog-500">Titles started</p></div></div>

    {continueWatching.length > 0 ? <div className="mt-10"><ContinueWatchingRow items={continueWatching.slice(0, 10)} /></div> : null}
    <div className="mt-8 flex flex-wrap gap-3"><Link to="/my-list" className={buttonStyles('primary')}>My List</Link>{user.isAdmin ? <Link to="/admin" className={buttonStyles('secondary')}>Admin</Link> : null}<button type="button" onClick={signOutAndLeave} className={buttonStyles('ghost')}><LogOut className="h-4 w-4"/>Sign out</button></div></div>;
}
