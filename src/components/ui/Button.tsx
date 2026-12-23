import type { ButtonHTMLAttributes } from 'react';
import { cn } from '../../lib/format';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'outline' | 'danger';
export type ButtonSize = 'sm' | 'md' | 'lg' | 'icon';

const BASE =
  'inline-flex select-none items-center justify-center gap-2 whitespace-nowrap rounded-full font-semibold transition-all duration-200 active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-50';

const VARIANTS: Record<ButtonVariant, string> = {
  primary:
    'bg-gradient-to-r from-mint-300 to-mint-500 text-ink-950 shadow-[0_10px_30px_-10px_rgba(63,230,165,0.55)] hover:from-mint-200 hover:to-mint-400',
  secondary: 'bg-white/10 text-white ring-1 ring-white/10 backdrop-blur-md hover:bg-white/15',
  ghost: 'text-fog-300 hover:bg-white/[0.08] hover:text-white',
  outline: 'text-mint-300 ring-1 ring-mint-500/50 hover:bg-mint-500/10',
  danger: 'bg-rose-500/90 text-white hover:bg-rose-500',
};

const SIZES: Record<ButtonSize, string> = {
  sm: 'h-9 px-4 text-sm',
  md: 'h-11 px-5 text-sm',
  lg: 'h-12 px-6 text-base',
  icon: 'h-11 w-11 p-0',
};

export function buttonStyles(
  variant: ButtonVariant = 'primary',
  size: ButtonSize = 'md',
  className?: string
): string {
  return cn(BASE, VARIANTS[variant], SIZES[size], className);
}

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
}

export function Button({ variant = 'primary', size = 'md', className, type, ...rest }: ButtonProps) {
  return <button type={type ?? 'button'} className={buttonStyles(variant, size, className)} {...rest} />;
}
