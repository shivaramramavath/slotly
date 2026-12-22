'use client';

import * as React from 'react';
import { ChevronDown, ChevronUp, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ProgressBar } from '@/components/ui/progress-bar';

export function ReadinessCard({
  percent,
  blocking,
  warnings,
  onClick,
  onOpenChecks,
}: {
  percent: number;
  blocking: number;
  warnings: number;
  onClick?: () => void;
  onOpenChecks?: () => void;
}) {
  const [collapsed, setCollapsed] = React.useState(false);
  const handleOpenChecks = onOpenChecks ?? onClick;

  return (
    <div
      aria-label="Blueprint readiness"
      className="w-60 rounded-xl border border-white/15 bg-zinc-950/95 p-3 text-left shadow-xl backdrop-blur transition hover:border-white/25"
    >
      <div className="flex items-center justify-between gap-2">
        <span className="mono-label text-[10px] text-zinc-400">READINESS</span>
        <div className="flex items-center gap-1.5">
          <span className="font-mono text-sm font-semibold text-zinc-100">{percent}%</span>
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            aria-expanded={!collapsed}
            aria-label={collapsed ? 'Expand readiness card' : 'Collapse readiness card'}
            title={collapsed ? 'Expand readiness card' : 'Collapse readiness card'}
            className="rounded p-0.5 text-zinc-400 transition hover:bg-white/10 hover:text-zinc-100"
          >
            {collapsed ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronUp className="h-3.5 w-3.5" />}
          </button>
        </div>
      </div>

      {!collapsed ? (
        <>
          <div className="mt-2">
            <ProgressBar value={percent} />
          </div>
          <div className="mt-2.5 flex items-center justify-between text-[11px]">
            <button
              type="button"
              onClick={handleOpenChecks}
              title="Open blocking checks"
              className="flex items-center gap-1.5 rounded px-1 py-0.5 text-red-400 transition hover:bg-red-500/10"
            >
              <span className="h-2 w-2 rounded-full bg-red-400" />
              {blocking} blocking
            </button>
            <button
              type="button"
              onClick={handleOpenChecks}
              title="Open warning checks"
              className="flex items-center gap-1.5 rounded px-1 py-0.5 text-amber-400 transition hover:bg-amber-500/10"
            >
              <span className="h-2 w-2 rounded-full bg-amber-400" />
              {warnings} warnings
            </button>
          </div>
        </>
      ) : null}
    </div>
  );
}

export function CanvasEmptyState({ onAddFirstSection }: { onAddFirstSection: () => void }) {
  return (
    <div className="pointer-events-auto max-w-sm rounded-xl border border-white/15 bg-zinc-950/95 p-5 text-center shadow-2xl">
      <p className="mono-label text-[10px] text-zinc-400">EMPTY BLUEPRINT</p>
      <h2 className="mt-1 text-base font-semibold text-zinc-100">Add your first section</h2>
      <p className="mt-1 text-xs text-zinc-400">
        Drag a level from the left palette onto the Institution node, or create a section now.
      </p>
      <Button variant="primary" size="sm" className="mt-3" onClick={onAddFirstSection}>
        <Plus className="mr-1.5 h-3.5 w-3.5" />
        Add first section
      </Button>
    </div>
  );
}
