'use client';

import * as React from 'react';
import { Button } from '@/shared/ui/button';
import { LoadingState } from './LoadingState';

export function DataBoundary<T>({
  isLoading,
  error,
  data,
  isEmpty,
  onRetry,
  loadingFallback,
  emptyFallback,
  children,
}: {
  isLoading: boolean;
  error: Error | null | undefined;
  data: T | null | undefined;
  isEmpty?: (data: T) => boolean;
  onRetry?: () => void;
  loadingFallback?: React.ReactNode;
  emptyFallback?: React.ReactNode;
  children: (data: T) => React.ReactNode;
}) {
  if (isLoading) {
    return <>{loadingFallback ?? <LoadingState message="Data is loading..." />}</>;
  }

  if (error) {
    return (
      <div
        role="alert"
        className="flex flex-col items-start gap-3 rounded-xl border border-red-500/30 bg-red-500/10 p-6 text-sm text-red-200"
      >
        <p>{error.message || 'Unable to load data.'}</p>
        {onRetry ? (
          <Button variant="secondary" size="sm" onClick={onRetry}>
            Retry
          </Button>
        ) : null}
      </div>
    );
  }

  if (!data || (isEmpty && isEmpty(data))) {
    return (
      <>
        {emptyFallback ?? (
          <div className="rounded-xl border border-white/10 bg-zinc-950/60 p-8 text-center text-sm text-zinc-400">
            No items yet.
          </div>
        )}
      </>
    );
  }

  return <>{children(data)}</>;
}
