import { Link } from 'react-router-dom';
import { buttonStyles } from '../components/ui/Button';
import { usePageTitle } from '../lib/format';

export default function NotFoundPage() {
  usePageTitle('Not found');
  return <main className="mx-auto flex min-h-[70vh] max-w-2xl items-center px-4 pt-24 text-center"><div className="w-full"><p className="font-display text-[7rem] font-black leading-none text-transparent bg-gradient-to-br from-mint-200 via-mint-500 to-emerald-800 bg-clip-text sm:text-[10rem]">404</p><h1 className="mt-2 font-display text-3xl font-bold text-white">This scene was cut.</h1><p className="mt-3 text-fog-400">The page you requested doesn’t exist or has moved.</p><div className="mt-6 flex justify-center gap-3"><Link to="/" className={buttonStyles('primary')}>Home</Link><Link to="/browse" className={buttonStyles('secondary')}>Browse</Link></div></div></main>;
}
