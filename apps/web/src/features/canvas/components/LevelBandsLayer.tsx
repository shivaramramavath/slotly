'use client';

import * as React from 'react';
import { useViewport } from '@xyflow/react';
import type { HierarchyLevelKey } from '@slotly/ops';
import type { LevelBand } from '../model/formatters';

export const LevelBandsLayer = React.memo(function LevelBandsLayer({
  bands,
  hoveredLevel,
  selectedLevel,
}: {
  bands: readonly LevelBand[];
  hoveredLevel: HierarchyLevelKey | null;
  selectedLevel: HierarchyLevelKey | null;
}) {
  const { x, y, zoom } = useViewport();

  if (bands.length === 0) return null;

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 overflow-hidden"
    >
      {bands.map((band) => {
        const top = band.y * zoom + y;
        const height = band.height * zoom;
        const isHighlighted = hoveredLevel === band.key || selectedLevel === band.key;
        const isDimmed = hoveredLevel !== null && hoveredLevel !== band.key;

        return (
          <div
            key={band.key}
            style={{ top, height }}
            className={`absolute left-0 right-0 transition-colors duration-150 ${
              isHighlighted
                ? 'bg-white/[0.03] border-y border-white/10'
                : isDimmed
                  ? 'opacity-40'
                  : 'border-y border-white/[0.03]'
            }`}
          >
            <div
              style={{ transform: `translateX(${Math.max(16, Math.min(260, x * 0.05 + 252))}px)` }}
              className="flex h-full items-start pt-2"
            >
              <span className="rounded bg-[#070709]/80 px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-wider text-zinc-500">
                {band.label}
                {band.optional ? ' · optional' : ''}
              </span>
            </div>
          </div>
        );
      })}
    </div>
  );
});
