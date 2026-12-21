import * as React from 'react';
import { cn } from '@/lib/cn';

export type StatusTone = 'info' | 'warning' | 'error' | 'success' | 'neutral';

export interface StatusChipProps {
  tone?: StatusTone;
  label?: string;
  children?: React.ReactNode;
  className?: string;
}

const TONE_CLASSES: Record<StatusTone, string> = {
  info: 'border-blue-500/30 bg-blue-500/10 text-blue-300',
  warning: 'border-amber-500/30 bg-amber-500/10 text-amber-300',
  error: 'border-red-500/30 bg-red-500/10 text-red-300',
  success: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300',
  neutral: 'border-white/15 bg-white/5 text-zinc-300',
};

const DOT_CLASSES: Record<StatusTone, string> = {
  info: 'bg-blue-400',
  warning: 'bg-amber-400',
  error: 'bg-red-400',
  success: 'bg-emerald-400',
  neutral: 'bg-zinc-400',
};

export function StatusChip({ tone = 'neutral', label, children, className }: StatusChipProps) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-mono text-[11px] uppercase tracking-wider',
        TONE_CLASSES[tone],
        className,
      )}
    >
      <span className={cn('h-1.5 w-1.5 rounded-full', DOT_CLASSES[tone])} aria-hidden="true" />
      <span>{label ?? children}</span>
    </span>
  );
}
