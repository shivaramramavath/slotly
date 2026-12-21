'use client';

import * as React from 'react';
import { Button } from './button';
import { Card, CardContent } from './card';
import { EmptyState } from './empty-state';

export interface DataStateViewProps {
  loading: boolean;
  error?: { message: string; requestId?: string } | null;
  empty: boolean;
  emptyTitle: string;
  emptyDescription: string;
  emptyAction?: { label: string; onClick: () => void };
  onRetry?: () => void;
  children: React.ReactNode;
}

export function DataStateView({
  loading,
  error,
  empty,
  emptyTitle,
  emptyDescription,
  emptyAction,
  onRetry,
  children,
}: DataStateViewProps) {
  if (loading) {
    return (
      <div className="space-y-3" aria-busy="true" aria-label="Loading">
        <div className="h-20 animate-pulse rounded-xl border border-white/10 bg-zinc-900/60" />
        <div className="h-20 animate-pulse rounded-xl border border-white/10 bg-zinc-900/60" />
      </div>
    );
  }

  if (error) {
    return (
      <Card>
        <CardContent className="flex flex-col gap-3 p-6 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-sm font-medium text-red-400">{error.message}</p>
            {error.requestId ? (
              <p className="mt-1 font-mono text-xs text-zinc-500">
                Request ID: {error.requestId}
              </p>
            ) : null}
          </div>
          {onRetry ? (
            <Button variant="secondary" onClick={onRetry}>
              Retry
            </Button>
          ) : null}
        </CardContent>
      </Card>
    );
  }

  if (empty) {
    return (
      <EmptyState
        title={emptyTitle}
        description={emptyDescription}
        action={
          emptyAction ? (
            <Button variant="primary" onClick={emptyAction.onClick}>
              {emptyAction.label}
            </Button>
          ) : undefined
        }
      />
    );
  }

  return <>{children}</>;
}
