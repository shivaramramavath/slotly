'use client';

import * as React from 'react';
import { ChevronLeft, ChevronRight, GripVertical, HelpCircle, Plus } from 'lucide-react';
import type { HierarchyLevelKey } from '@slotly/ops';
import type { CanvasGraphNode, CanvasPaletteItem } from '../api/canvas.api';
import { getLevelDisabledReason } from '../model/drop-rules';

export function LevelRail({
  levels,
  nodes,
  highlighted = false,
  onQuickAdd,
  onDragLevelStart,
  onDragLevelEnd,
}: {
  levels: readonly CanvasPaletteItem[];
  nodes: readonly CanvasGraphNode[];
  highlighted?: boolean;
  onQuickAdd: (level: HierarchyLevelKey) => void;
  onDragLevelStart?: (level: HierarchyLevelKey) => void;
  onDragLevelEnd?: () => void;
}) {
  const [collapsed, setCollapsed] = React.useState(false);

  if (collapsed) {
    return (
      <aside
        aria-label="Hierarchy levels"
        className="flex items-center bg-transparent"
      >
        <button
          type="button"
          onClick={() => setCollapsed(false)}
          title="Expand hierarchy levels"
          aria-label="Expand hierarchy levels"
          className="flex items-center gap-1.5 rounded-lg border border-white/15 bg-transparent px-2.5 py-1.5 text-zinc-300 backdrop-blur-sm transition hover:border-white/30 hover:text-white"
        >
          <span className="mono-label text-[10px] text-zinc-400">HIERARCHY LEVELS</span>
          <ChevronRight className="h-3.5 w-3.5" />
        </button>
      </aside>
    );
  }

  return (
    <aside
      aria-label="Hierarchy levels"
      className={`flex max-h-[calc(100vh-12rem)] w-56 flex-col bg-transparent ${
        highlighted ? 'rounded-xl ring-1 ring-white/25 p-1' : ''
      }`}
    >
      <div className="flex items-center justify-between px-1 py-1.5">
        <div className="flex items-center gap-1.5">
          <span className="mono-label text-[10px] text-zinc-400">HIERARCHY LEVELS</span>
          <span
            title="Drag a level onto a valid parent node on the canvas, or click + to add."
            className="text-zinc-500 hover:text-zinc-300"
          >
            <HelpCircle className="h-3.5 w-3.5" />
          </span>
        </div>
        <button
          type="button"
          onClick={() => setCollapsed(true)}
          title="Collapse hierarchy levels"
          aria-label="Collapse hierarchy levels"
          className="rounded p-1 text-zinc-400 transition hover:bg-white/5 hover:text-zinc-100"
        >
          <ChevronLeft className="h-3.5 w-3.5" />
        </button>
      </div>

      <div className="flex-1 space-y-1.5 overflow-y-auto py-1 pr-1">
        {levels
          .filter((l) => l.enabled)
          .map((lvl) => {
            const disabledReason = getLevelDisabledReason(lvl, lvl.count, nodes, levels);
            const isDisabled = disabledReason !== null;
            const countLabel =
              lvl.maxCount !== null && lvl.maxCount !== undefined
                ? `${lvl.count}/${lvl.maxCount}`
                : String(lvl.count);

            return (
              <div
                key={lvl.key}
                role="button"
                tabIndex={isDisabled ? -1 : 0}
                aria-disabled={isDisabled}
                title={disabledReason ?? `Drag or press Enter to add ${lvl.label}`}
                draggable={!isDisabled}
                onDragStart={(e) => {
                  if (isDisabled) {
                    e.preventDefault();
                    return;
                  }
                  e.dataTransfer.setData('application/slotly-level', lvl.key);
                  e.dataTransfer.effectAllowed = 'copy';
                  onDragLevelStart?.(lvl.key);
                }}
                onDragEnd={() => onDragLevelEnd?.()}
                onKeyDown={(e) => {
                  if (isDisabled) return;
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onQuickAdd(lvl.key);
                  }
                }}
                className={`group rounded-lg px-2.5 py-2 backdrop-blur-[2px] transition ${
                  lvl.optional
                    ? 'border border-dashed border-white/15 bg-transparent'
                    : 'border border-white/15 bg-transparent'
                } ${
                  isDisabled
                    ? 'cursor-not-allowed opacity-55'
                    : 'cursor-grab hover:border-white/30 hover:bg-white/[0.03] active:cursor-grabbing'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-1.5">
                    <GripVertical className="h-3.5 w-3.5 shrink-0 text-zinc-600" />
                    <span className="truncate text-xs font-medium text-zinc-100">{lvl.label}</span>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <span
                      className={`font-mono text-[11px] ${
                        lvl.count === 0 ? 'text-zinc-500' : 'text-zinc-300'
                      }`}
                    >
                      {countLabel}
                    </span>
                    {!isDisabled ? (
                      <button
                        type="button"
                        aria-label={`Add ${lvl.label}`}
                        title={`Add ${lvl.label}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          onQuickAdd(lvl.key);
                        }}
                        className="rounded border border-white/10 bg-zinc-900 p-0.5 text-zinc-300 transition hover:border-white/30 hover:text-white"
                      >
                        <Plus className="h-3 w-3" />
                      </button>
                    ) : null}
                  </div>
                </div>
                {disabledReason && lvl.key !== 'institution' ? (
                  <div className="mt-1 pl-5 text-[10px] text-zinc-500">{disabledReason}</div>
                ) : null}
              </div>
            );
          })}
      </div>

      <div className="px-1 pt-2">
        <div className="flex items-center gap-2 whitespace-nowrap text-[11px] text-zinc-500">
          <span className="inline-block h-2.5 w-4 rounded-sm border border-dashed border-white/35" />
          <span>Dashed = optional</span>
        </div>
      </div>
    </aside>
  );
}
