'use client';

import { Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ProgressBar } from '@/components/ui/progress-bar';

export function ReadinessCard({
  percent,
  blocking,
  warnings,
  onClick,
}: {
  percent: number;
  blocking: number;
  warnings: number;
  onClick?: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="w-60 rounded-xl border border-white/15 bg-zinc-950/95 p-3 text-left shadow-xl backdrop-blur transition hover:border-white/30"
    >
      <div className="flex items-center justify-between">
        <span className="mono-label text-[10px] text-zinc-400">READINESS</span>
        <span className="font-mono text-sm font-semibold text-zinc-100">{percent}%</span>
      </div>
      <div className="mt-2">
        <ProgressBar value={percent} />
      </div>
      <div className="mt-2.5 flex items-center justify-between text-[11px]">
        <span className="flex items-center gap-1.5 text-red-400">
          <span className="h-2 w-2 rounded-full bg-red-400" />
          {blocking} blocking
        </span>
        <span className="flex items-center gap-1.5 text-amber-400">
          <span className="h-2 w-2 rounded-full bg-amber-400" />
          {warnings} warnings
        </span>
      </div>
    </button>
  );
}

export function LegendPill() {
  return (
    <div className="flex items-center gap-3 rounded-full border border-white/15 bg-zinc-950/95 px-3 py-1.5 text-[11px] text-zinc-300 shadow-lg">
      <span className="flex items-center gap-1.5">
        <span className="h-2 w-2 rounded-full bg-emerald-400" />
        Complete
      </span>
      <span className="flex items-center gap-1.5">
        <span className="h-2 w-2 rounded-full bg-amber-400" />
        Attention
      </span>
      <span className="flex items-center gap-1.5">
        <span className="h-2 w-2 rounded-full bg-red-400" />
        Blocked
      </span>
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
