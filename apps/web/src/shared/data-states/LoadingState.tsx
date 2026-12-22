'use client';

import * as React from 'react';
import { Loader2 } from 'lucide-react';
import { cn } from '@/lib/cn';

export function LoadingState({
  message = 'Data is loading...',
  fullPage = false,
  className,
}: {
  message?: string;
  fullPage?: boolean;
  className?: string;
}) {
  return (
    <div
      role="status"
      aria-live="polite"
      className={cn(
        'flex flex-col items-center justify-center gap-3 rounded-xl border border-white/10 bg-zinc-950/60 p-8 text-center',
        fullPage && 'min-h-[60vh] border-none bg-transparent',
        className,
      )}
    >
      <Loader2 className="h-5 w-5 animate-spin text-slotly-yellow" aria-hidden="true" />
      <p className="text-sm font-medium text-zinc-200">{message}</p>
      <div className="mt-1 w-full max-w-xs space-y-2" aria-hidden="true">
        <div className="h-2.5 w-3/4 mx-auto animate-pulse rounded bg-white/10" />
        <div className="h-2.5 w-1/2 mx-auto animate-pulse rounded bg-white/5" />
      </div>
    </div>
  );
}
