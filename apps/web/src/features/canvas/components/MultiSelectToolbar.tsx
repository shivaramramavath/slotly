'use client';

import * as React from 'react';
import {
  AlignCenterHorizontal,
  AlignCenterVertical,
  Copy,
  Maximize,
  Trash2,
} from 'lucide-react';

export interface MultiSelectToolbarProps {
  selectedCount: number;
  locked: boolean;
  onDuplicate: () => void;
  onDelete: () => void;
  onAlignHorizontal: () => void;
  onAlignVertical: () => void;
  onFitSelected: () => void;
}

export function MultiSelectToolbar({
  selectedCount,
  locked,
  onDuplicate,
  onDelete,
  onAlignHorizontal,
  onAlignVertical,
  onFitSelected,
}: MultiSelectToolbarProps) {
  if (selectedCount < 2) return null;

  return (
    <div
      role="toolbar"
      aria-label="Multi-selection actions"
      className="pointer-events-auto absolute left-1/2 top-4 z-20 flex -translate-x-1/2 items-center gap-1 rounded-xl border border-slotly-border bg-slotly-surface/95 px-2.5 py-1.5 text-xs text-zinc-200 shadow-2xl backdrop-blur"
    >
      <span className="mr-1 rounded bg-white/10 px-2 py-0.5 font-mono text-[11px] font-medium text-white">
        {selectedCount} selected
      </span>

      <button
        type="button"
        title="Fit selected (Shift+1)"
        aria-label="Fit selected nodes"
        onClick={onFitSelected}
        className="rounded p-1.5 text-zinc-300 hover:bg-white/10 hover:text-white"
      >
        <Maximize className="h-3.5 w-3.5" />
      </button>

      {!locked ? (
        <>
          <button
            type="button"
            title="Align horizontally"
            aria-label="Align horizontally"
            onClick={onAlignHorizontal}
            className="rounded p-1.5 text-zinc-300 hover:bg-white/10 hover:text-white"
          >
            <AlignCenterHorizontal className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            title="Align vertically"
            aria-label="Align vertically"
            onClick={onAlignVertical}
            className="rounded p-1.5 text-zinc-300 hover:bg-white/10 hover:text-white"
          >
            <AlignCenterVertical className="h-3.5 w-3.5" />
          </button>
          <span className="mx-0.5 h-4 w-px bg-white/10" />
          <button
            type="button"
            title="Duplicate selected (Ctrl+D)"
            aria-label="Duplicate selected"
            onClick={onDuplicate}
            className="rounded p-1.5 text-zinc-300 hover:bg-white/10 hover:text-white"
          >
            <Copy className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            title="Delete selected (Del)"
            aria-label="Delete selected"
            onClick={onDelete}
            className="rounded p-1.5 text-red-400 hover:bg-red-500/15"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </>
      ) : null}
    </div>
  );
}
