import { Bookmark } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { Title } from '../types';
import { useWatchlist } from '../context/WatchlistContext';
import { useContinueWatching } from '../lib/progress';
import { usePageTitle } from '../lib/format';
import { PosterCard } from '../components/media/PosterCard';
import { ContinueWatchingRow } from '../components/media/ContinueWatchingRow';
import { EmptyState } from '../components/ui/EmptyState';
import { buttonStyles } from '../components/ui/Button';

export default function MyListPage() {
  usePageTitle('My List');
  const { items, loading } = useWatchlist();
  const continueWatching = useContinueWatching();
  const titles: Title[] = items.map((item) => ({ id: item.id, type: item.type, title: item.title, overview: '', posterUrl: item.posterUrl, backdropUrl: null, year: item.year, genres: [], rating: item.rating, voteCount: 0, popularity: 0 }));

  return <div className="mx-auto max-w-[1400px] px-4 pt-24 pb-16 sm:px-6 sm:pt-28 lg:px-10"><header><p className="text-xs font-semibold uppercase tracking-[0.22em] text-mint-400">Saved titles</p><h1 className="mt-2 font-display text-3xl font-extrabold text-white sm:text-4xl">My List <span className="text-fog-500">{items.length}</span></h1></header>{continueWatching.length > 0 ? <div className="mt-8"><ContinueWatchingRow items={continueWatching.slice(0, 10)} /></div> : null}<div className="mt-8">{loading ? <p className="text-sm text-fog-500">Loading your list…</p> : items.length === 0 ? <EmptyState icon={Bookmark} title="Your list is ready for a first pick" description="Save movies and series to find them quickly here." action={<Link to="/browse" className={buttonStyles('primary')}>Browse titles</Link>} /> : <div className="grid grid-cols-2 gap-x-3 gap-y-6 sm:grid-cols-3 sm:gap-x-4 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">{titles.map((title) => <PosterCard key={`${title.type}-${title.id}`} title={title} />)}</div>}</div><p className="mt-8 text-xs text-fog-600">Guests’ lists are saved on this device. Sign in to upgrade to a Supabase-backed list when configured.</p></div>;
}
