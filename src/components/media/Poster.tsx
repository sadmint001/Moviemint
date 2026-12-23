import { useState } from 'react';
import { Film, Tv } from 'lucide-react';
import type { MediaType } from '../../types';
import { cn } from '../../lib/format';

interface Palette {
  from: string;
  mid: string;
  to: string;
  accent: string;
}

const PALETTES: Palette[] = [
  { from: '#123d35', mid: '#0f6b55', to: '#05100d', accent: '#8cf5c9' },
  { from: '#1e1b4b', mid: '#4338ca', to: '#090918', accent: '#a5b4fc' },
  { from: '#3b0d2a', mid: '#9d174d', to: '#12040c', accent: '#f9a8d4' },
  { from: '#3a1c07', mid: '#b45309', to: '#140902', accent: '#fcd34d' },
  { from: '#082f49', mid: '#0369a1', to: '#03111c', accent: '#7dd3fc' },
  { from: '#2e1065', mid: '#7c3aed', to: '#0d0620', accent: '#c4b5fd' },
  { from: '#052e2b', mid: '#0f766e', to: '#031311', accent: '#5eead4' },
  { from: '#3f1d1d', mid: '#b91c1c', to: '#160707', accent: '#fca5a5' },
  { from: '#1c2a12', mid: '#4d7c0f', to: '#0a1006', accent: '#bef264' },
  { from: '#1f2937', mid: '#475569', to: '#0a0f16', accent: '#cbd5e1' },
];

function hashString(input: string): number {
  let h = 0;
  for (let i = 0; i < input.length; i++) {
    h = (h * 31 + input.charCodeAt(i)) | 0;
  }
  return Math.abs(h);
}

function initialsOf(title: string): string {
  const words = title.split(/\s+/).filter(Boolean);
  if (words.length === 0) return '?';
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return (words[0][0] + words[1][0]).toUpperCase();
}

/**
 * Renders the real poster when available, otherwise generated "mint art":
 * a deterministic palette + monogram + title footer so demo posters never break.
 */
export function Poster({
  title,
  posterUrl,
  type,
  year,
  className,
}: {
  title: string;
  posterUrl: string | null;
  type?: MediaType;
  year?: string | null;
  className?: string;
}) {
  const [failed, setFailed] = useState(false);
  const palette = PALETTES[hashString(title) % PALETTES.length];

  if (posterUrl && !failed) {
    return (
      <img
        src={posterUrl}
        alt={`${title} poster`}
        loading="lazy"
        decoding="async"
        draggable={false}
        onError={() => setFailed(true)}
        className={cn('mm-img-fade h-full w-full object-cover', className)}
      />
    );
  }

  const initials = initialsOf(title);

  return (
    <div
      role="img"
      aria-label={`${title} poster art`}
      className={cn('relative flex h-full w-full flex-col justify-between overflow-hidden', className)}
      style={{
        backgroundImage: `linear-gradient(155deg, ${palette.from} 0%, ${palette.mid} 52%, ${palette.to} 100%)`,
      }}
    >
      <div
        aria-hidden
        className="pointer-events-none absolute -right-1/4 -top-1/4 h-3/4 w-3/4 rounded-full opacity-40 blur-2xl"
        style={{ backgroundColor: palette.accent }}
      />
      <div
        aria-hidden
        className="pointer-events-none absolute -bottom-1/3 -left-1/4 h-2/3 w-2/3 rounded-full opacity-25 blur-2xl"
        style={{ backgroundColor: palette.accent }}
      />
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 opacity-[0.07]"
        style={{
          backgroundImage:
            'repeating-linear-gradient(115deg, transparent 0 14px, rgba(255,255,255,0.9) 14px 15px)',
        }}
      />
      <span
        aria-hidden
        className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 select-none font-display text-[6.5rem] font-extrabold leading-none tracking-tighter text-white/[0.09]"
      >
        {initials}
      </span>

      <div className="relative flex items-center justify-between px-3 pt-3 text-[9px] font-semibold uppercase tracking-[0.22em] text-white/55">
        <span>MovieMint</span>
        {type === 'tv' ? (
          <Tv className="h-3.5 w-3.5" aria-hidden />
        ) : (
          <Film className="h-3.5 w-3.5" aria-hidden />
        )}
      </div>

      <div className="relative p-3">
        <div className="mb-2 h-[3px] w-7 rounded-full" style={{ backgroundColor: palette.accent }} />
        <p className="line-clamp-2 font-display text-[13px] font-semibold leading-tight text-white/95 sm:text-sm">
          {title}
        </p>
        <p className="mt-1 text-[9px] font-medium uppercase tracking-[0.18em] text-white/55">
          {type === 'tv' ? 'Series' : 'Film'}
          {year ? ` · ${year}` : ''}
        </p>
      </div>
    </div>
  );
}
