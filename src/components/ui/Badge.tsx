import type { ReactNode } from 'react';
import { cn } from '../../lib/format';

type Tone = 'neutral' | 'mint' | 'outline' | 'amber' | 'dark' | 'rose';

const TONES: Record<Tone, string> = {
  neutral: 'bg-white/10 text-fog-200 ring-1 ring-white/10',
  mint: 'bg-mint-500/15 text-mint-300 ring-1 ring-mint-500/30',
  outline: 'text-fog-200 ring-1 ring-white/20',
  amber: 'bg-amber-400/15 text-amber-300 ring-1 ring-amber-400/25',
  dark: 'bg-ink-950/70 text-fog-100 ring-1 ring-white/10 backdrop-blur-sm',
  rose: 'bg-rose-500/15 text-rose-300 ring-1 ring-rose-500/25',
};

export function Badge({
  children,
  tone = 'neutral',
  className,
}: {
  children: ReactNode;
  tone?: Tone;
  className?: string;
}) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wider',
        TONES[tone],
        className
      )}
    >
      {children}
    </span>
  );
}
