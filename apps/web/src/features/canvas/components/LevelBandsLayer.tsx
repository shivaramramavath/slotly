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
  const { y, zoom } = useViewport();

  if (bands.length === 0) return null;

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 overflow-hidden"
    >
      {bands.map((band) => {
        const top = band.y * zoom + y;
        const isHighlighted = hoveredLevel === band.key || selectedLevel === band.key;
        const isDimmed = hoveredLevel !== null && hoveredLevel !== band.key;

        return (
          <div
            key={band.key}
            style={{ top: top + 8 }}
            className={`absolute left-[260px] transition-opacity duration-150 ${
              isDimmed ? 'opacity-30' : isHighlighted ? 'opacity-100' : 'opacity-70'
            }`}
          >
            <span
              className={`inline-block rounded px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-wider ${
                isHighlighted
                  ? 'bg-white/[0.06] text-zinc-200'
                  : 'text-zinc-500'
              }`}
            >
              {band.label}
              {band.optional ? ' · opt' : ''}
            </span>
          </div>
        );
      })}
    </div>
  );
});
