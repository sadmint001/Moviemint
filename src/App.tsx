import { lazy, Suspense, useEffect } from 'react';
import { BrowserRouter, Outlet, Route, Routes, useLocation } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { ToastProvider } from './context/ToastContext';
import { WatchlistProvider } from './context/WatchlistContext';
import { TopNav } from './components/layout/TopNav';
import { Footer } from './components/layout/Footer';
import { PageLoader } from './components/ui/Skeleton';
import BrowsePage from './pages/BrowsePage';
import HomePage from './pages/HomePage';
import SearchPage from './pages/SearchPage';
import { track } from './lib/analytics';
import { initTvRemoteNavigation } from './lib/tvRemote';

const TitlePage = lazy(() => import('./pages/TitlePage')); 
const WatchPage = lazy(() => import('./pages/WatchPage'));
const MyListPage = lazy(() => import('./pages/MyListPage'));
const AuthPage = lazy(() => import('./pages/AuthPage'));
const ProfilePage = lazy(() => import('./pages/ProfilePage'));
const AdminPage = lazy(() => import('./pages/AdminPage'));
const CategoriesPage = lazy(() => import('./pages/CategoriesPage'));
const LiveTvPage = lazy(() => import('./pages/LiveTvPage'));
const LiveTvPlayerPage = lazy(() => import('./pages/LiveTvPlayerPage'));
const SportsPage = lazy(() => import('./pages/SportsPage'));
const MatchPage = lazy(() => import('./pages/MatchPage'));
const StaticPage = lazy(() => import('./pages/StaticPage'));
const NotFoundPage = lazy(() => import('./pages/NotFoundPage'));

function RouteEffects() {
  const location = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
    track('page_view', { title: document.title });
  }, [location.pathname, location.search]);
  return null;
}

function SiteChrome() {
  const location = useLocation();
  const hideFooter = location.pathname.startsWith('/watch/');
  return <div className="flex min-h-screen flex-col"><TopNav /><main className="flex-1"><Outlet /></main>{!hideFooter ? <Footer /> : null}</div>;
}

function AppRoutes() {
  return <><RouteEffects /><Routes><Route element={<SiteChrome />}><Route index element={<HomePage />} /><Route path="movies" element={<BrowsePage presetType="movie" />} /><Route path="series" element={<BrowsePage presetType="tv" />} /><Route path="browse" element={<BrowsePage presetType="all" />} /><Route path="categories" element={<CategoriesPage />} /><Route path="search" element={<SearchPage />} /><Route path="view/:type/:id" element={<TitlePage />} /><Route path="watch/:type/:id" element={<WatchPage />} /><Route path="live-tv" element={<LiveTvPage />} /><Route path="live-tv/garden" element={<LiveTvPage />} /><Route path="live-tv/watch/:data" element={<LiveTvPlayerPage />} /><Route path="sports" element={<SportsPage />} /><Route path="match/:id" element={<MatchPage />} /><Route path="my-list" element={<MyListPage />} /><Route path="login" element={<AuthPage mode="signin" />} /><Route path="signup" element={<AuthPage mode="signup" />} /><Route path="profile" element={<ProfilePage />} /><Route path="admin" element={<AdminPage />} /><Route path="about" element={<StaticPage eyebrow="About" title="About MovieMint" body="MovieMint is a discovery and streaming hub powered by TMDB metadata, multi-server playback, and local/cloud watchlists." />} /><Route path="contact" element={<StaticPage eyebrow="Support" title="Contact" body="Reach the operator via the project repository or your configured contact endpoint." />} /><Route path="faq" element={<StaticPage eyebrow="Help" title="FAQ" body="Use the Server button in the player to switch between available playback mirrors, or open the Download panel for Torrentio and TeraBox links." />} /><Route path="privacy" element={<StaticPage eyebrow="Legal" title="Privacy Policy" body="Watchlists and progress are stored locally in your browser unless you sign in with a configured Supabase account." />} /><Route path="copyright" element={<StaticPage eyebrow="Legal" title="Copyright & DMCA" body="MovieMint does not host media files on its own servers. Third-party embed providers and indexers are controlled by their respective operators." />} /><Route path="*" element={<NotFoundPage />} /></Route></Routes></>;
}

export default function App() {
  useEffect(() => initTvRemoteNavigation(), []);
  return <BrowserRouter><ToastProvider><AuthProvider><WatchlistProvider><Suspense fallback={<PageLoader />}><AppRoutes /></Suspense></WatchlistProvider></AuthProvider></ToastProvider></BrowserRouter>;
}
