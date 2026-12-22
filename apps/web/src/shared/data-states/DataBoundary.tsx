'use client';

import * as React from 'react';
import { useDelayedLoading } from '@/shared/hooks/use-delayed-loading';
import { Button } from '@/shared/ui/button';
import { LoadingState } from './LoadingState';

export function DataBoundary<T>({
  isLoading,
  isFetching = false,
  loadingLabel = 'Loading data...',
  delayMs = 180,
  minVisibleMs = 300,
  error,
  data,
  isEmpty,
  onRetry,
  loadingFallback,
  emptyFallback,
  children,
}: {
  isLoading: boolean;
  isFetching?: boolean;
  loadingLabel?: string;
  delayMs?: number;
  minVisibleMs?: number;
  error: Error | null | undefined;
  data: T | null | undefined;
  isEmpty?: (data: T) => boolean;
  onRetry?: () => void;
  loadingFallback?: React.ReactNode;
  emptyFallback?: React.ReactNode;
  children: (data: T) => React.ReactNode;
}) {
  const showDelayedSkeleton = useDelayedLoading(isLoading && !data, { delayMs, minVisibleMs });

  if (isLoading && !data) {
    if (!showDelayedSkeleton) {
      return (
        <div role="status" aria-busy="true" aria-live="polite" className="min-h-[120px]">
          <span className="sr-only">{loadingLabel}</span>
        </div>
      );
    }
    return (
      <LoadingState message={loadingLabel}>
        {loadingFallback}
      </LoadingState>
    );
  }

  if (error && !data) {
    const reqId = (error as { requestId?: string }).requestId;
    return (
      <div
        role="alert"
        className="flex flex-col items-center justify-center rounded-xl border border-red-500/30 bg-red-500/10 p-6 text-center"
      >
        <p className="text-sm font-medium text-red-200">{error.message}</p>
        {reqId ? (
          <p className="mt-1 font-mono text-xs text-red-300/80">Request ID: {reqId}</p>
        ) : null}
        {onRetry ? (
          <Button variant="secondary" size="sm" onClick={onRetry} className="mt-3">
            Retry
          </Button>
        ) : null}
      </div>
    );
  }

  if (!data || (isEmpty && isEmpty(data))) {
    return <>{emptyFallback ?? null}</>;
  }

  return (
    <div aria-busy={isFetching ? 'true' : undefined} className="relative space-y-2">
      {isFetching ? (
        <div
          role="status"
          aria-live="polite"
          className="flex items-center justify-end gap-2 text-xs text-zinc-400"
        >
          <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-slotly-yellow motion-reduce:animate-none" />
          <span>Updating...</span>
        </div>
      ) : null}
      <div className={isFetching ? 'opacity-80 transition-opacity' : undefined}>
        {children(data)}
      </div>
    </div>
  );
}
