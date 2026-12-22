import * as React from 'react';
import { Skeleton } from './skeleton';

export function StatCardSkeleton() {
  return (
    <div
      aria-hidden="true"
      className="rounded-xl border border-white/10 bg-slotly-surface p-5 space-y-2.5"
    >
      <Skeleton className="h-3 w-20" />
      <Skeleton className="h-8 w-16" />
    </div>
  );
}

export function CardSkeleton({ rows = 3 }: { rows?: number }) {
  return (
    <div
      aria-hidden="true"
      className="rounded-xl border border-white/10 bg-slotly-surface p-5 space-y-3"
    >
      <div className="flex items-center justify-between">
        <Skeleton className="h-4 w-36" />
        <Skeleton className="h-4 w-16" />
      </div>
      <div className="space-y-2.5 pt-1">
        {Array.from({ length: rows }).map((_, i) => (
          <Skeleton key={i} className="h-3.5 w-full" />
        ))}
      </div>
    </div>
  );
}

export function TableSkeleton({
  rows = 5,
  columns = 4,
}: {
  rows?: number;
  columns?: number;
}) {
  return (
    <div aria-hidden="true" className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex gap-2">
          <Skeleton className="h-8 w-20" />
          <Skeleton className="h-8 w-24" />
          <Skeleton className="h-8 w-24" />
        </div>
        <Skeleton className="h-9 w-56" />
      </div>
      <div className="overflow-hidden rounded-xl border border-white/10 bg-zinc-950/60">
        <div className="grid grid-cols-4 gap-4 border-b border-white/10 px-4 py-3">
          {Array.from({ length: columns }).map((_, c) => (
            <Skeleton key={c} className="h-3 w-20" />
          ))}
        </div>
        <div className="divide-y divide-white/5">
          {Array.from({ length: rows }).map((_, r) => (
            <div key={r} className="grid grid-cols-4 items-center gap-4 px-4 py-3.5">
              {Array.from({ length: columns }).map((_, c) => (
                <Skeleton key={c} className="h-4 w-full max-w-[160px]" />
              ))}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function ChartSkeleton({ heightClass = 'h-72' }: { heightClass?: string }) {
  return (
    <div
      aria-hidden="true"
      className="rounded-xl border border-white/10 bg-slotly-surface p-5 space-y-4"
    >
      <div className="flex items-center justify-between">
        <Skeleton className="h-4 w-32" />
        <Skeleton className="h-3 w-16" />
      </div>
      <div className={`flex items-end gap-3 pt-4 ${heightClass}`}>
        <Skeleton className="h-1/3 flex-1" />
        <Skeleton className="h-2/3 flex-1" />
        <Skeleton className="h-1/2 flex-1" />
        <Skeleton className="h-4/5 flex-1" />
        <Skeleton className="h-2/5 flex-1" />
        <Skeleton className="h-3/4 flex-1" />
      </div>
    </div>
  );
}

export function FormSkeleton({ fields = 4 }: { fields?: number }) {
  return (
    <div
      aria-hidden="true"
      className="rounded-xl border border-white/10 bg-slotly-surface p-6 space-y-5"
    >
      <Skeleton className="h-6 w-48" />
      <div className="grid gap-4 sm:grid-cols-2">
        {Array.from({ length: fields }).map((_, i) => (
          <div key={i} className="space-y-2">
            <Skeleton className="h-3 w-24" />
            <Skeleton className="h-10 w-full" />
          </div>
        ))}
      </div>
      <div className="flex justify-end gap-2 pt-2">
        <Skeleton className="h-9 w-24" />
        <Skeleton className="h-9 w-28" />
      </div>
    </div>
  );
}

export function DetailHeaderSkeleton() {
  return (
    <div aria-hidden="true" className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-2">
          <Skeleton className="h-3 w-32" />
          <Skeleton className="h-7 w-64" />
          <Skeleton className="h-4 w-44" />
        </div>
        <div className="flex gap-2">
          <Skeleton className="h-9 w-24" />
          <Skeleton className="h-9 w-24" />
        </div>
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        <StatCardSkeleton />
        <StatCardSkeleton />
        <StatCardSkeleton />
      </div>
    </div>
  );
}

export function WizardSkeleton() {
  return (
    <div aria-hidden="true" className="mx-auto max-w-6xl space-y-6 px-6 py-10">
      <Skeleton className="h-5 w-28" />
      <div className="grid gap-8 lg:grid-cols-[290px_1fr]">
        <div className="space-y-3">
          {[1, 2, 3, 4].map((i) => (
            <Skeleton key={i} className="h-[68px] w-full rounded-xl" />
          ))}
          <Skeleton className="h-2 w-full rounded-full" />
        </div>
        <FormSkeleton fields={6} />
      </div>
    </div>
  );
}

export function CanvasSkeleton() {
  return (
    <div aria-hidden="true" className="flex h-screen flex-col bg-[#09090b]">
      <div className="flex h-14 items-center justify-between border-b border-white/10 px-4">
        <Skeleton className="h-5 w-48" />
        <div className="flex gap-2">
          <Skeleton className="h-8 w-28" />
          <Skeleton className="h-8 w-32" />
        </div>
      </div>
      <div className="flex min-h-0 flex-1">
        <div className="hidden w-52 border-r border-white/10 p-3 space-y-2.5 md:block">
          {[1, 2, 3, 4, 5].map((i) => (
            <Skeleton key={i} className="h-12 w-full rounded-xl" />
          ))}
        </div>
        <div className="relative flex-1 p-8">
          <div className="mx-auto flex max-w-xl flex-col items-center gap-8 pt-10">
            <Skeleton className="h-20 w-56 rounded-xl" />
            <div className="flex gap-8">
              <Skeleton className="h-20 w-48 rounded-xl" />
              <Skeleton className="h-20 w-48 rounded-xl" />
            </div>
          </div>
        </div>
        <div className="hidden w-96 border-l border-white/10 p-4 space-y-3 lg:block">
          <Skeleton className="h-8 w-full" />
          <Skeleton className="h-24 w-full rounded-xl" />
          <Skeleton className="h-24 w-full rounded-xl" />
        </div>
      </div>
    </div>
  );
}

export function RoutePageSkeleton() {
  return (
    <div aria-hidden="true" className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-5">
        <div className="space-y-2">
          <Skeleton className="h-3 w-24" />
          <Skeleton className="h-7 w-56" />
          <Skeleton className="h-4 w-72" />
        </div>
        <div className="flex gap-2">
          <Skeleton className="h-9 w-28" />
          <Skeleton className="h-9 w-28" />
        </div>
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCardSkeleton />
        <StatCardSkeleton />
        <StatCardSkeleton />
        <StatCardSkeleton />
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <CardSkeleton rows={4} />
        <CardSkeleton rows={4} />
      </div>
    </div>
  );
}
