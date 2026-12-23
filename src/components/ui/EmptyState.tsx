import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from '../../lib/format';

export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
  className,
}: {
  icon?: LucideIcon;
  title: string;
  description?: string;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        'flex flex-col items-center justify-center gap-3 rounded-2xl border border-dashed border-white/10 bg-white/[0.02] px-6 py-14 text-center',
        className
      )}
    >
      {Icon ? (
        <div className="grid h-14 w-14 place-items-center rounded-2xl bg-mint-500/10 text-mint-400 ring-1 ring-mint-500/20">
          <Icon className="h-6 w-6" aria-hidden />
        </div>
      ) : null}
      <h2 className="font-display text-xl font-semibold text-fog-50">{title}</h2>
      {description ? <p className="max-w-md text-sm leading-relaxed text-fog-400">{description}</p> : null}
      {action ? <div className="mt-2">{action}</div> : null}
    </div>
  );
}
