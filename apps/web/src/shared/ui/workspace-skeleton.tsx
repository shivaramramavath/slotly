import * as React from 'react';
import { Skeleton } from './skeleton';

export function HeaderSkeleton() {
  return (
    <header
      aria-hidden="true"
      className="flex h-14 shrink-0 items-center justify-between gap-4 border-b border-[#242529] bg-[#0A0A0A] px-4"
    >
      <div className="flex items-center gap-3">
        <Skeleton className="h-5 w-14 rounded" />
        <span className="text-[#242529]">/</span>
        <Skeleton className="h-3.5 w-16" />
        <span className="text-[#242529]">/</span>
        <Skeleton className="h-4 w-36" />
        <Skeleton className="hidden h-5 w-20 rounded-full sm:block" />
      </div>

      <div className="hidden items-center gap-2 xl:flex">
        {[24, 28, 20, 24].map((w, idx) => (
          <React.Fragment key={idx}>
            <div className="flex items-center gap-1.5">
              <Skeleton className="h-4 w-4 rounded-full" />
              <Skeleton className={`h-3 w-${w}`} />
            </div>
            {idx < 3 ? <div className="h-px w-6 bg-[#242529]" /> : null}
          </React.Fragment>
        ))}
      </div>

      <div className="flex items-center gap-2">
        <Skeleton className="hidden h-4 w-16 sm:block" />
        <Skeleton className="h-8 w-20 rounded-lg" />
        <Skeleton className="h-8 w-8 rounded-lg" />
        <Skeleton className="h-8 w-32 rounded-lg" />
      </div>
    </header>
  );
}

export function NodeExplorerSkeleton() {
  const treeItems = [
    { indent: 0, w: 'w-28', hasChildren: true },
    { indent: 1, w: 'w-24', hasChildren: true },
    { indent: 2, w: 'w-20', hasChildren: true },
    { indent: 3, w: 'w-24', hasChildren: false },
    { indent: 3, w: 'w-20', hasChildren: false },
    { indent: 1, w: 'w-28', hasChildren: false },
  ];

  return (
    <div aria-hidden="true" className="space-y-2.5 pt-2">
      <div className="flex items-center justify-between px-1">
        <Skeleton className="h-2.5 w-24" />
        <Skeleton className="h-4 w-4 rounded" />
      </div>
      <Skeleton className="h-8 w-full rounded-lg" />
      <div className="space-y-1.5 pt-1">
        {treeItems.map((item, idx) => (
          <div
            key={idx}
            style={{ paddingLeft: `${item.indent * 12 + 6}px` }}
            className="flex items-center gap-2 py-1"
          >
            <Skeleton className="h-3 w-3 shrink-0 rounded-sm" />
            <Skeleton className={`h-3 ${item.w}`} />
          </div>
        ))}
      </div>
    </div>
  );
}

export function SidebarSkeleton() {
  const navWidths = ['w-24', 'w-28', 'w-20', 'w-24', 'w-16'];

  return (
    <aside
      aria-hidden="true"
      className="hidden w-60 shrink-0 flex-col justify-between border-r border-[#242529] bg-[#0D0D0F] p-3 md:flex"
    >
      <div className="space-y-4">
        <div className="flex items-center justify-between px-1 py-1">
          <div className="flex items-center gap-2">
            <Skeleton className="h-5 w-5 rounded" />
            <Skeleton className="h-3.5 w-28" />
          </div>
          <Skeleton className="h-6 w-6 rounded" />
        </div>

        <div className="space-y-1.5">
          {navWidths.map((w, idx) => (
            <div
              key={idx}
              className="flex items-center justify-between rounded-lg border border-[#242529] bg-[#111214]/70 px-2.5 py-2"
            >
              <div className="flex items-center gap-2">
                <Skeleton className="h-3.5 w-3.5 rounded-sm" />
                <Skeleton className={`h-3 ${w}`} />
              </div>
              <Skeleton className="h-3 w-5" />
            </div>
          ))}
        </div>

        <div className="h-px bg-[#242529]" />

        <NodeExplorerSkeleton />
      </div>

      <div className="flex items-center justify-between border-t border-[#242529] pt-3">
        <Skeleton className="h-3 w-28" />
        <Skeleton className="h-5 w-10 rounded" />
      </div>
    </aside>
  );
}

export function BlueprintNodeSkeleton({
  titleWidth = 'w-28',
  metaWidth = 'w-20',
  dashed = false,
}: {
  titleWidth?: string;
  metaWidth?: string;
  dashed?: boolean;
}) {
  return (
    <div
      aria-hidden="true"
      className={`relative w-52 rounded-xl bg-[#111214] px-3.5 py-2.5 shadow-lg ${
        dashed ? 'border border-dashed border-[#242529]' : 'border border-[#242529]'
      }`}
    >
      <div className="flex items-center justify-between">
        <Skeleton className="h-2.5 w-16" />
        <Skeleton className="h-2 w-2 rounded-full" />
      </div>
      <Skeleton className={`mt-2 h-4 ${titleWidth}`} />
      <Skeleton className={`mt-1.5 h-3 ${metaWidth}`} />
      <Skeleton className="mt-2.5 h-1 w-full rounded-full" />
      <span className="absolute -bottom-1 left-1/2 h-2 w-2 -translate-x-1/2 rounded-full border border-[#242529] bg-[#0D0D0F]" />
    </div>
  );
}

export function BlueprintEdgesSkeleton() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 560 440"
      className="pointer-events-none absolute inset-0 h-full w-full"
      preserveAspectRatio="xMidYMin meet"
    >
      {/* Department -> Program -> Year */}
      <path d="M280 76 L280 112" stroke="#242529" strokeWidth="1.5" fill="none" />
      <path d="M280 184 L280 220" stroke="#242529" strokeWidth="1.5" fill="none" />
      {/* Year -> Semester 1 & Semester 2 */}
      <path
        d="M280 292 C280 314, 152 308, 152 332"
        stroke="#242529"
        strokeWidth="1.5"
        strokeDasharray="5 4"
        fill="none"
      />
      <path
        d="M280 292 C280 314, 408 308, 408 332"
        stroke="#242529"
        strokeWidth="1.5"
        strokeDasharray="5 4"
        fill="none"
      />
      {/* Semester 1 -> Section -> Batch */}
      <path d="M152 404 L152 436" stroke="#242529" strokeWidth="1.5" fill="none" />
    </svg>
  );
}

export function CanvasGraphSkeleton({
  statusMessage = 'Preparing blueprint canvas...',
}: {
  statusMessage?: string;
}) {
  return (
    <div
      aria-label={statusMessage}
      aria-busy="true"
      className="relative flex flex-1 flex-col items-center justify-center overflow-hidden bg-[#0A0A0A]"
      style={{
        backgroundImage: 'radial-gradient(rgba(255,255,255,0.08) 1px, transparent 1px)',
        backgroundSize: '22px 22px',
      }}
    >
      {/* Subtle Readiness Skeleton */}
      <div className="absolute right-4 top-4 hidden w-56 rounded-xl border border-[#242529] bg-[#111214]/90 p-3 sm:block">
        <div className="flex items-center justify-between">
          <Skeleton className="h-2.5 w-16" />
          <Skeleton className="h-4 w-10" />
        </div>
        <Skeleton className="mt-2.5 h-1.5 w-full rounded-full" />
        <div className="mt-2.5 flex justify-between">
          <Skeleton className="h-2.5 w-16" />
          <Skeleton className="h-2.5 w-16" />
        </div>
      </div>

      {/* Centered Academic Hierarchy Graph Skeleton */}
      <div className="relative mx-auto flex w-full max-w-[560px] flex-col items-center px-4 py-6">
        <BlueprintEdgesSkeleton />

        <div className="relative z-10 flex flex-col items-center gap-9">
          <BlueprintNodeSkeleton titleWidth="w-32" metaWidth="w-24" />
          <BlueprintNodeSkeleton titleWidth="w-28" metaWidth="w-20" />
          <BlueprintNodeSkeleton titleWidth="w-24" metaWidth="w-16" />

          <div className="grid grid-cols-2 gap-10">
            <BlueprintNodeSkeleton titleWidth="w-24" metaWidth="w-20" dashed />
            <BlueprintNodeSkeleton titleWidth="w-28" metaWidth="w-16" dashed />
          </div>

          <div className="grid grid-cols-2 gap-10">
            <div className="flex flex-col items-center gap-7">
              <BlueprintNodeSkeleton titleWidth="w-24" metaWidth="w-16" />
              <BlueprintNodeSkeleton titleWidth="w-20" metaWidth="w-14" dashed />
            </div>
            <div />
          </div>
        </div>
      </div>

      {/* Loading Context Pill + Bottom Toolbar Skeleton */}
      <div className="pointer-events-none absolute bottom-16 left-1/2 -translate-x-1/2">
        <div className="flex items-center gap-2 rounded-full border border-[#242529] bg-[#111214]/95 px-3 py-1 text-[11px] text-[#777982] shadow-lg">
          <span className="h-1.5 w-1.5 rounded-full bg-[#FFD21F]" />
          <span>{statusMessage}</span>
        </div>
      </div>

      <div className="absolute bottom-4 left-1/2 flex -translate-x-1/2 items-center gap-2 rounded-xl border border-[#242529] bg-[#111214]/95 px-3 py-2 shadow-xl">
        {[1, 2, 3, 4, 5, 6, 7].map((i) => (
          <Skeleton key={i} className="h-5 w-5 rounded" />
        ))}
      </div>
    </div>
  );
}

export function ResourceCardSkeleton() {
  return (
    <div
      aria-hidden="true"
      className="flex items-center justify-between gap-3 rounded-lg border border-[#242529] bg-[#111214] px-3 py-2.5"
    >
      <div className="flex items-center gap-2.5">
        <Skeleton className="h-3.5 w-3.5 rounded-sm" />
        <div className="space-y-1.5">
          <Skeleton className="h-3.5 w-32" />
          <Skeleton className="h-2.5 w-24" />
        </div>
      </div>
      <Skeleton className="h-4 w-12 rounded-full" />
    </div>
  );
}

export function InspectorSkeleton() {
  return (
    <aside
      aria-hidden="true"
      className="hidden w-96 shrink-0 flex-col border-l border-[#242529] bg-[#0D0D0F] lg:flex"
    >
      <div className="flex items-center justify-between border-b border-[#242529] px-4 py-3">
        <div className="flex items-center gap-2.5">
          <Skeleton className="h-7 w-7 rounded-lg" />
          <div className="space-y-1.5">
            <Skeleton className="h-2.5 w-16" />
            <Skeleton className="h-4 w-32" />
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Skeleton className="h-5 w-16 rounded-full" />
          <Skeleton className="h-6 w-6 rounded" />
        </div>
      </div>

      <div className="flex gap-4 border-b border-[#242529] px-4 py-2.5">
        <Skeleton className="h-3.5 w-14" />
        <Skeleton className="h-3.5 w-16" />
        <Skeleton className="h-3.5 w-20" />
        <Skeleton className="h-3.5 w-12" />
      </div>

      <div className="flex-1 space-y-4 p-4">
        <div className="space-y-2">
          <Skeleton className="h-2.5 w-24" />
          <Skeleton className="h-8 w-full rounded-lg" />
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <div className="space-y-1.5">
            <Skeleton className="h-2.5 w-16" />
            <Skeleton className="h-8 w-full rounded-lg" />
          </div>
          <div className="space-y-1.5">
            <Skeleton className="h-2.5 w-14" />
            <Skeleton className="h-8 w-full rounded-lg" />
          </div>
        </div>

        <div className="space-y-2 pt-1">
          <Skeleton className="h-2.5 w-28" />
          <ResourceCardSkeleton />
          <ResourceCardSkeleton />
          <ResourceCardSkeleton />
        </div>

        <Skeleton className="h-8 w-full rounded-lg" />
      </div>

      <div className="border-t border-[#242529] p-4">
        <Skeleton className="h-9 w-full rounded-lg" />
      </div>
    </aside>
  );
}

export function WorkspaceSkeleton({
  statusMessage = 'Preparing blueprint canvas...',
}: {
  statusMessage?: string;
}) {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-busy="true"
      className="flex h-screen flex-col bg-[#0A0A0A]"
    >
      <HeaderSkeleton />
      <div className="flex min-h-0 flex-1">
        <SidebarSkeleton />
        <CanvasGraphSkeleton statusMessage={statusMessage} />
        <InspectorSkeleton />
      </div>
    </div>
  );
}
