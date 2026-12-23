import { useState, type FormEvent } from 'react';
import { Eye, EyeOff, LockKeyhole, ShieldCheck, Sparkles } from 'lucide-react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { usePageTitle } from '../lib/format';
import { DEMO_TITLES } from '../lib/demoData';
import { Button } from '../components/ui/Button';
import { Poster } from '../components/media/Poster';

export default function AuthPage({ mode }: { mode: 'signin' | 'signup' }) {
  usePageTitle(mode === 'signin' ? 'Sign in' : 'Create account');
  const { signIn, signUp, mode: authMode } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [confirmation, setConfirmation] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError(''); setConfirmation(false); setSubmitting(true);
    if (!email.trim()) { setError('Enter your email address.'); setSubmitting(false); return; }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { setError('Enter a valid email address.'); setSubmitting(false); return; }
    if (password.length < 6) { setError('Password must be at least 6 characters.'); setSubmitting(false); return; }
    const result = mode === 'signin' ? await signIn(email, password) : await signUp(name, email, password);
    setSubmitting(false);
    if (result.error) { setError(result.error); return; }
    if (result.needsConfirmation) { setConfirmation(true); return; }
    const state = location.state as { from?: string } | null;
    navigate(state?.from ?? '/', { replace: true });
  };

  const posters = DEMO_TITLES.slice(0, 6);
  return <div className="mx-auto min-h-[calc(100vh-80px)] max-w-[1200px] px-4 pb-12 pt-24 sm:px-6 lg:flex lg:items-center lg:px-10"><div className="grid overflow-hidden rounded-3xl bg-ink-900 ring-1 ring-white/[0.08] lg:min-h-[620px] lg:grid-cols-[1.05fr_.95fr]"> 
    <aside className="relative hidden overflow-hidden bg-gradient-to-br from-mint-800 via-ink-900 to-ink-950 p-10 lg:block"><div className="absolute inset-0 opacity-25" style={{ backgroundImage: 'radial-gradient(circle at 20% 20%, #3fe6a5 0, transparent 30%)' }} /><div className="relative"><div className="grid grid-cols-3 gap-3">{posters.map((title) => <div key={`${title.type}-${title.id}`} className="aspect-[2/3] overflow-hidden rounded-xl ring-1 ring-white/10"><Poster title={title.title} posterUrl={title.posterUrl} type={title.type} /></div>)}</div><h2 className="mt-8 font-display text-4xl font-bold leading-tight text-white">Pick up the story<br/><span className="text-mint-300">where you left off.</span></h2><ul className="mt-6 space-y-3 text-sm text-fog-300"><li className="flex items-center gap-2"><Sparkles className="h-4 w-4 text-mint-400" />Personal watchlist</li><li className="flex items-center gap-2"><LockKeyhole className="h-4 w-4 text-mint-400" />Resume watching</li><li className="flex items-center gap-2"><ShieldCheck className="h-4 w-4 text-mint-400" />Privacy-minded demo mode</li></ul></div></aside>

    <section className="flex items-center p-6 sm:p-10"><div className="w-full max-w-md mx-auto"><div className="mb-7"><p className="text-xs font-semibold uppercase tracking-[0.2em] text-mint-400">{mode === 'signin' ? 'Welcome back' : 'Join MovieMint'}</p><h1 className="mt-2 font-display text-3xl font-bold text-white">{mode === 'signin' ? 'Sign in' : 'Create account'}</h1><p className="mt-3 rounded-xl bg-white/[0.04] px-3 py-2 text-xs text-fog-400 ring-1 ring-white/[0.06]">{authMode === 'demo' ? 'Demo auth — accounts stay in this browser' : 'Secure auth via Supabase'}</p></div>
      {error ? <div role="alert" className="mb-4 rounded-xl border border-rose-500/20 bg-rose-500/10 px-4 py-3 text-sm text-rose-300">{error}</div> : null}{confirmation ? <div className="mb-4 rounded-xl border border-mint-500/20 bg-mint-500/10 px-4 py-3 text-sm text-mint-200">Check your email to confirm your account before signing in.</div> : null}
      <form onSubmit={onSubmit} className="space-y-4">{mode === 'signup' ? <label className="block"><span className="mb-1.5 block text-xs font-semibold text-fog-300">Name</span><input value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" className="h-12 w-full rounded-xl bg-white/[0.06] px-4 text-sm text-white outline-none ring-1 ring-white/10 focus:ring-mint-500/50" placeholder="Your name" /></label> : null}<label className="block"><span className="mb-1.5 block text-xs font-semibold text-fog-300">Email</span><input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" className="h-12 w-full rounded-xl bg-white/[0.06] px-4 text-sm text-white outline-none ring-1 ring-white/10 focus:ring-mint-500/50" placeholder="you@example.com" /></label><label className="block"><span className="mb-1.5 block text-xs font-semibold text-fog-300">Password</span><div className="relative"><input type={showPassword ? 'text' : 'password'} value={password} onChange={(e) => setPassword(e.target.value)} autoComplete={mode === 'signin' ? 'current-password' : 'new-password'} className="h-12 w-full rounded-xl bg-white/[0.06] px-4 pr-12 text-sm text-white outline-none ring-1 ring-white/10 focus:ring-mint-500/50" placeholder="At least 6 characters" /><button type="button" onClick={() => setShowPassword((v) => !v)} aria-label={showPassword ? 'Hide password' : 'Show password'} className="absolute right-2 top-1/2 grid h-8 w-8 -translate-y-1/2 place-items-center rounded-lg text-fog-400 hover:bg-white/10">{showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}</button></div></label><Button type="submit" variant="primary" size="lg" className="w-full" disabled={submitting}>{submitting ? 'Please wait…' : mode === 'signin' ? 'Sign in' : 'Create account'}</Button></form>
      {mode === 'signup' && authMode === 'demo' ? <p className="mt-4 text-xs leading-relaxed text-fog-500">For the admin preview, use an email ending in <code className="text-mint-300">@moviemint.local</code>, for example <code className="text-mint-300">admin@moviemint.local</code>.</p> : null}
      <p className="mt-6 text-center text-sm text-fog-400">{mode === 'signin' ? 'New to MovieMint?' : 'Already have an account?'} <Link to={mode === 'signin' ? '/signup' : '/login'} className="font-semibold text-mint-300 hover:text-mint-200">{mode === 'signin' ? 'Create account' : 'Sign in'}</Link></p>
    </div></section></div></div>;
}
