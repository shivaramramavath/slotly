'use client';

import type { HierarchyLevelKey } from '@slotly/ops';
import { GripVertical } from 'lucide-react';
import type { CanvasPaletteItem } from '../api/canvas.api';

export function LevelRail({
  levels,
  highlighted,
  onQuickAdd,
}: {
  levels: CanvasPaletteItem[];
  highlighted?: boolean;
  onQuickAdd: (level: HierarchyLevelKey) => void;
}) {
  return (
    <aside
      aria-label="Academic hierarchy palette"
      className={`flex w-52 shrink-0 flex-col justify-between border-r border-white/10 bg-[#0b0b0e] p-3 ${
        highlighted ? 'ring-1 ring-inset ring-yellow-400/50' : ''
      }`}
    >
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <span className="mono-label text-[10px] text-zinc-400">HIERARCHY LEVELS</span>
        </div>

        <div className="space-y-1.5">
          {levels
            .filter((l) => l.enabled)
            .map((lvl) => {
              const isRoot = lvl.key === 'institution';
              const atMax = lvl.maxCount !== undefined && lvl.count >= lvl.maxCount;
              return (
                <div
                  key={lvl.key}
                  draggable={!isRoot && !atMax}
                  onDragStart={(e) => {
                    e.dataTransfer.setData('application/slotly-level', lvl.key);
                    e.dataTransfer.effectAllowed = 'copy';
                  }}
                  onClick={() => {
                    if (!isRoot && !atMax) onQuickAdd(lvl.key);
                  }}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if ((e.key === 'Enter' || e.key === ' ') && !isRoot && !atMax) {
                      e.preventDefault();
                      onQuickAdd(lvl.key);
                    }
                  }}
                  aria-label={`${lvl.label} level, ${lvl.count} placed${lvl.optional ? ', optional' : ', required'}`}
                  className={`group flex items-center justify-between rounded-lg px-2.5 py-2 text-xs transition ${
                    lvl.optional
                      ? 'border border-dashed border-white/20 bg-zinc-950/60 hover:border-white/35'
                      : 'border border-white/15 bg-zinc-900/90 hover:border-white/35'
                  } ${isRoot || atMax ? 'cursor-default opacity-75' : 'cursor-grab active:cursor-grabbing'}`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    {!isRoot ? (
                      <GripVertical className="h-3.5 w-3.5 shrink-0 text-zinc-600 group-hover:text-zinc-400" />
                    ) : null}
                    <div className="truncate">
                      <div className="font-medium text-zinc-200 truncate">{lvl.label}</div>
                      <div className="text-[10px] text-zinc-500">
                        {lvl.optional ? 'optional' : 'required'}
                      </div>
                    </div>
                  </div>
                  <span className="ml-2 rounded bg-zinc-800 px-1.5 py-0.5 font-mono text-[10px] text-zinc-300">
                    {lvl.maxCount ? `${lvl.count}/${lvl.maxCount}` : lvl.count}
                  </span>
                </div>
              );
            })}
        </div>
      </div>

      <p className="mt-4 border-t border-white/10 pt-2.5 font-mono text-[10px] uppercase tracking-wider text-zinc-500">
        DASHED = OPTIONAL · DRAG ONTO PARENT
      </p>
    </aside>
  );
}
