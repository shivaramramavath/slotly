import * as React from 'react';
import { cn } from '@/shared/lib/cn';

export function Skeleton({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        'skeleton-shimmer rounded-md bg-[#1A1B1F] motion-reduce:animate-none',
        className,
      )}
      {...props}
    />
  );
}
