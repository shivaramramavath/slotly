'use client';

import * as React from 'react';
import { cn } from '@/shared/lib/cn';
import { RoutePageSkeleton } from '@/shared/ui/skeletons';

export function LoadingState({
  message = 'Loading data...',
  fullPage = false,
  className,
  children,
}: {
  message?: string;
  fullPage?: boolean;
  className?: string;
  children?: React.ReactNode;
}) {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-busy="true"
      className={cn(fullPage && 'min-h-[60vh]', className)}
    >
      <span className="sr-only">{message}</span>
      {children ?? <RoutePageSkeleton />}
    </div>
  );
}
