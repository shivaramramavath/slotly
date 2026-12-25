import * as React from 'react';
import { cn } from '@/shared/lib/cn';

export function ProgressBar({
  value,
  label,
  rightText,
  className,
}: {
  value: number;
  label?: string;
  rightText?: string;
  className?: string;
}) {
  const clamped = Math.max(0, Math.min(100, value));
  return (
    <div className={cn('space-y-1.5', className)}>
      {label || rightText ? (
        <div className="flex items-center justify-between gap-2">
          {label ? <span className="mono-label">{label}</span> : <span />}
          <span className="font-mono text-xs text-zinc-300">{rightText ?? `${clamped}%`}</span>
        </div>
      ) : null}
      <div
        role="progressbar"
        aria-valuenow={clamped}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={label ?? 'Progress'}
        className="h-2 w-full overflow-hidden rounded-full bg-white/10"
      >
        <div
          className="h-full rounded-full bg-slotly-yellow transition-[width] duration-300 ease-out motion-reduce:transition-none"
          style={{ width: `${clamped}%` }}
        />
      </div>
    </div>
  );
}
