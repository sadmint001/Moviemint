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

const TitlePage = lazy(() => import('./pages/TitlePage')); 
const WatchPage = lazy(() => import('./pages/WatchPage'));
const MyListPage = lazy(() => import('./pages/MyListPage'));
const AuthPage = lazy(() => import('./pages/AuthPage'));
const ProfilePage = lazy(() => import('./pages/ProfilePage'));
const AdminPage = lazy(() => import('./pages/AdminPage'));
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
  return <><RouteEffects /><Routes><Route element={<SiteChrome />}><Route index element={<HomePage />} /><Route path="movies" element={<BrowsePage presetType="movie" />} /><Route path="series" element={<BrowsePage presetType="tv" />} /><Route path="browse" element={<BrowsePage presetType="all" />} /><Route path="search" element={<SearchPage />} /><Route path="view/:type/:id" element={<TitlePage />} /><Route path="watch/:type/:id" element={<WatchPage />} /><Route path="my-list" element={<MyListPage />} /><Route path="login" element={<AuthPage mode="signin" />} /><Route path="signup" element={<AuthPage mode="signup" />} /><Route path="profile" element={<ProfilePage />} /><Route path="admin" element={<AdminPage />} /><Route path="*" element={<NotFoundPage />} /></Route></Routes></>;
}

export default function App() {
  return <BrowserRouter><ToastProvider><AuthProvider><WatchlistProvider><Suspense fallback={<PageLoader />}><AppRoutes /></Suspense></WatchlistProvider></AuthProvider></ToastProvider></BrowserRouter>;
}
