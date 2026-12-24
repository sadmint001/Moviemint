import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  ChevronDown,
  ListVideo,
  LogOut,
  Menu,
  Play,
  Search,
  Shield,
  UserRound,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useWatchlist } from '../../context/WatchlistContext';
import { cn, initials } from '../../lib/format';
import { buttonStyles } from '../ui/Button';

const NAV_LINKS = [
  { to: '/', label: 'Home', end: true },
  { to: '/series', label: 'TV Shows' },
  { to: '/movies', label: 'Movies' },
  { to: '/categories', label: 'Categories' },
  { to: '/browse?sort=newest', label: 'New & Popular' },
  { to: '/live-tv', label: 'Live TV' },
  { to: '/sports', label: 'Sports' },
  { to: '/my-list', label: 'My List' },
];

function Logo() {
  return (
    <Link to="/" className="group flex shrink-0 items-center gap-2.5" aria-label="MovieMint — home">
      <span className="grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br from-mint-300 to-mint-600 text-ink-950 shadow-lg shadow-mint-500/20 transition-transform duration-200 group-hover:scale-105">
        <Play className="h-4 w-4 translate-x-[1px] fill-current" aria-hidden />
      </span>
      <span className="font-display text-xl font-extrabold tracking-tight text-white">
        Movie<span className="text-mint-400">Mint</span>
      </span>
    </Link>
  );
}

export function TopNav() {
  const [scrolled, setScrolled] = useState(false);
  const [query, setQuery] = useState('');
  const [menuOpen, setMenuOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [userOpen, setUserOpen] = useState(false);
  const userMenuRef = useRef<HTMLDivElement>(null);
  const location = useLocation();
  const navigate = useNavigate();
  const { user, signOut } = useAuth();
  const { items } = useWatchlist();

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    setMenuOpen(false);
    setMobileOpen(false);
    setUserOpen(false);
  }, [location.pathname, location.search]);

  useEffect(() => {
    if (!userOpen) return;
    const onPointerDown = (event: MouseEvent) => {
      if (userMenuRef.current && !userMenuRef.current.contains(event.target as Node)) {
        setUserOpen(false);
      }
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setUserOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [userOpen]);

  const submitSearch = (event: FormEvent) => {
    event.preventDefault();
    const q = query.trim();
    navigate(q ? `/search?q=${encodeURIComponent(q)}` : '/search');
    setQuery('');
    setMobileOpen(false);
  };

  const handleSignOut = () => {
    void signOut();
    setUserOpen(false);
    navigate('/');
  };

  const navLinkClass = ({ isActive }: { isActive: boolean }) =>
    cn(
      'rounded-full px-3 py-2 text-sm font-medium transition-colors',
      isActive ? 'bg-white/[0.08] text-mint-300' : 'text-fog-300 hover:bg-white/[0.06] hover:text-white'
    );

  return (
    <header
      className={cn(
        'fixed inset-x-0 top-0 z-50 transition-all duration-300',
        scrolled || mobileOpen
          ? 'border-b border-white/[0.06] bg-ink-900/85 backdrop-blur-xl'
          : 'bg-gradient-to-b from-ink-950/90 via-ink-950/45 to-transparent'
      )}
    >
      <div className="mx-auto flex h-16 max-w-[1400px] items-center gap-3 px-4 sm:h-[68px] sm:gap-5 sm:px-6 lg:px-10">
        <Logo />

        <nav aria-label="Primary" className="hidden items-center gap-0.5 md:flex">
          {NAV_LINKS.map((link) => (
            <NavLink key={link.to} to={link.to} end={link.end} className={navLinkClass}>
              {link.label}
              {link.to === '/my-list' && items.length > 0 ? (
                <span className="ml-1.5 rounded-full bg-mint-500/15 px-1.5 py-0.5 text-[10px] font-bold text-mint-300">
                  {items.length}
                </span>
              ) : null}
            </NavLink>
          ))}
        </nav>

        <div className="ml-auto flex items-center gap-2">
          <form onSubmit={submitSearch} role="search" className="relative hidden lg:block">
            <label htmlFor="nav-search" className="sr-only">
              Search movies and series
            </label>
            <Search
              aria-hidden
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-fog-500"
            />
            <input
              id="nav-search"
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search titles…"
              autoComplete="off"
              className="h-10 w-52 rounded-full bg-white/[0.06] pl-9 pr-4 text-sm text-fog-100 outline-none ring-1 ring-white/10 transition-all duration-200 placeholder:text-fog-600 focus:w-64 focus:bg-white/10 focus:ring-mint-500/50 xl:w-60"
            />
          </form>

          <Link
            to="/search"
            aria-label="Search"
            className="grid h-10 w-10 place-items-center rounded-full text-fog-200 transition hover:bg-white/10 hover:text-white lg:hidden"
          >
            <Search className="h-[18px] w-[18px]" aria-hidden />
          </Link>

          {user ? (
            <div ref={userMenuRef} className="relative">
              <button
                type="button"
                onClick={() => setUserOpen((open) => !open)}
                aria-haspopup="menu"
                aria-expanded={userOpen}
                className="flex items-center gap-1.5 rounded-full p-0.5 pr-1.5 text-fog-200 transition hover:bg-white/[0.08]"
              >
                <span className="grid h-8 w-8 place-items-center rounded-full bg-gradient-to-br from-mint-300 to-mint-600 text-xs font-bold text-ink-950">
                  {initials(user.name)}
                </span>
                <ChevronDown
                  className={cn('h-4 w-4 transition-transform', userOpen && 'rotate-180')}
                  aria-hidden
                />
              </button>

              {userOpen ? (
                <div
                  role="menu"
                  className="glass absolute right-0 top-12 w-60 animate-scale-in rounded-2xl p-2 shadow-2xl shadow-black/50"
                >
                  <div className="border-b border-white/[0.06] px-3 py-2.5">
                    <p className="truncate text-sm font-semibold text-white">{user.name}</p>
                    <p className="truncate text-xs text-fog-500">{user.email}</p>
                  </div>
                  <div className="py-1.5">
                    <Link
                      to="/profile"
                      role="menuitem"
                      className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm text-fog-200 transition hover:bg-white/[0.07] hover:text-white"
                    >
                      <UserRound className="h-4 w-4" aria-hidden /> Profile
                    </Link>
                    <Link
                      to="/my-list"
                      role="menuitem"
                      className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm text-fog-200 transition hover:bg-white/[0.07] hover:text-white"
                    >
                      <ListVideo className="h-4 w-4" aria-hidden /> My List
                      {items.length > 0 ? (
                        <span className="ml-auto text-xs text-fog-500">{items.length}</span>
                      ) : null}
                    </Link>
                    {user.isAdmin ? (
                      <Link
                        to="/admin"
                        role="menuitem"
                        className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm text-fog-200 transition hover:bg-white/[0.07] hover:text-white"
                      >
                        <Shield className="h-4 w-4" aria-hidden /> Admin
                      </Link>
                    ) : null}
                  </div>
                  <div className="border-t border-white/[0.06] pt-1.5">
                    <button
                      type="button"
                      role="menuitem"
                      onClick={handleSignOut}
                      className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-sm text-fog-200 transition hover:bg-rose-500/10 hover:text-rose-300"
                    >
                      <LogOut className="h-4 w-4" aria-hidden /> Sign out
                    </button>
                  </div>
                </div>
              ) : null}
            </div>
          ) : (
            <Link to="/login" className={buttonStyles('primary', 'sm')}>
              Sign in
            </Link>
          )}

          <button
            type="button"
            onClick={() => setMobileOpen((open) => !open)}
            aria-label={mobileOpen ? 'Close menu' : 'Open menu'}
            aria-expanded={mobileOpen}
            className="grid h-10 w-10 place-items-center rounded-full text-fog-200 transition hover:bg-white/10 hover:text-white md:hidden"
          >
            {mobileOpen ? <X className="h-5 w-5" aria-hidden /> : <Menu className="h-5 w-5" aria-hidden />}
          </button>
        </div>
      </div>

      {mobileOpen ? (
        <div className="animate-fade-in border-t border-white/[0.06] bg-ink-900/95 px-4 pb-5 pt-3 backdrop-blur-xl md:hidden">
          <form onSubmit={submitSearch} role="search" className="relative mb-3">
            <label htmlFor="mobile-search" className="sr-only">
              Search movies and series
            </label>
            <Search
              aria-hidden
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-fog-500"
            />
            <input
              id="mobile-search"
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search titles…"
              autoComplete="off"
              className="h-11 w-full rounded-full bg-white/[0.06] pl-9 pr-4 text-sm text-fog-100 outline-none ring-1 ring-white/10 placeholder:text-fog-600 focus:ring-mint-500/50"
            />
          </form>
          <nav aria-label="Mobile" className="grid grid-cols-2 gap-1.5">
            {NAV_LINKS.map((link) => (
              <NavLink
                key={link.to}
                to={link.to}
                end={link.end}
                className={({ isActive }) =>
                  cn(
                    'rounded-xl px-4 py-2.5 text-sm font-medium transition',
                    isActive ? 'bg-mint-500/10 text-mint-300' : 'text-fog-200 hover:bg-white/[0.06]'
                  )
                }
              >
                {link.label}
              </NavLink>
            ))}
          </nav>
          {user ? (
            <div className="mt-3 flex items-center justify-between gap-2 border-t border-white/[0.06] pt-3">
              <Link to="/profile" className="flex min-w-0 items-center gap-2.5">
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-gradient-to-br from-mint-300 to-mint-600 text-xs font-bold text-ink-950">
                  {initials(user.name)}
                </span>
                <span className="truncate text-sm text-fog-200">{user.name}</span>
              </Link>
              <button
                type="button"
                onClick={handleSignOut}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-medium text-rose-300 transition hover:bg-rose-500/10"
              >
                <LogOut className="h-4 w-4" aria-hidden /> Sign out
              </button>
            </div>
          ) : (
            <div className="mt-3 flex gap-2 border-t border-white/[0.06] pt-3">
              <Link to="/login" className={buttonStyles('secondary', 'sm', 'flex-1')}>
                Sign in
              </Link>
              <Link to="/signup" className={buttonStyles('primary', 'sm', 'flex-1')}>
                Create account
              </Link>
            </div>
          )}
        </div>
      ) : null}
    </header>
  );
}
