'use client';

import * as React from 'react';
import {
  Building2,
  Calendar,
  ChevronLeft,
  ChevronRight,
  FolderTree,
  GraduationCap,
  HelpCircle,
  Layers,
  LayoutGrid,
  Plus,
  Split,
  Users,
} from 'lucide-react';
import type { HierarchyLevelKey } from '@slotly/ops';
import type { CanvasGraphNode, CanvasPaletteItem } from '../api/canvas.api';
import { getLevelDisabledReason } from '../model/drop-rules';

const LEVEL_ICONS: Record<HierarchyLevelKey, React.ComponentType<{ className?: string }>> = {
  institution: Building2,
  department: FolderTree,
  program: GraduationCap,
  year: Calendar,
  semester: Layers,
  section: Users,
  batch: Split,
};

export function LevelRail({
  levels,
  nodes,
  highlighted = false,
  selectedLevel = null,
  hoveredLevel = null,
  breadcrumb = [],
  onQuickAdd,
  onDragLevelStart,
  onDragLevelEnd,
  onHoverLevel,
  onFocusLevel,
  onSelectAllLevel,
  onFitLevels,
}: {
  levels: readonly CanvasPaletteItem[];
  nodes: readonly CanvasGraphNode[];
  highlighted?: boolean;
  selectedLevel?: HierarchyLevelKey | null;
  hoveredLevel?: HierarchyLevelKey | null;
  breadcrumb?: readonly CanvasGraphNode[];
  onQuickAdd: (level: HierarchyLevelKey) => void;
  onDragLevelStart?: (level: HierarchyLevelKey) => void;
  onDragLevelEnd?: () => void;
  onHoverLevel?: (level: HierarchyLevelKey | null) => void;
  onFocusLevel?: (level: HierarchyLevelKey) => void;
  onSelectAllLevel?: (level: HierarchyLevelKey) => void;
  onFitLevels?: () => void;
}) {
  const [collapsed, setCollapsed] = React.useState(false);
  const [rovingIdx, setRovingIdx] = React.useState(0);
  const itemRefs = React.useRef<Array<HTMLDivElement | null>>([]);

  const enabledLevels = React.useMemo(() => levels.filter((l) => l.enabled), [levels]);

  const statusByLevel = React.useMemo(() => {
    const map = new Map<HierarchyLevelKey, 'blocked' | 'attention' | 'complete'>();
    for (const n of nodes) {
      const cur = map.get(n.level);
      if (n.status === 'blocked') {
        map.set(n.level, 'blocked');
      } else if (n.status === 'attention' && cur !== 'blocked') {
        map.set(n.level, 'attention');
      } else if (!cur) {
        map.set(n.level, n.status);
      }
    }
    return map;
  }, [nodes]);

  if (collapsed) {
    return (
      <aside aria-label="Hierarchy levels" className="flex items-center bg-transparent">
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
        highlighted ? 'rounded-xl p-1 ring-1 ring-white/25' : ''
      }`}
    >
      <div className="flex items-center justify-between px-1 py-1.5">
        <div className="flex items-center gap-1.5">
          <span className="mono-label text-[10px] text-zinc-400">HIERARCHY LEVELS</span>
          <span
            title="Hover to highlight a level band, click to focus, double-click to select, or drag onto a valid parent."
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

      {breadcrumb.length > 0 ? (
        <div
          aria-label="Selected node path"
          className="mb-1 flex flex-wrap items-center gap-1 px-1 text-[10px] text-zinc-400"
        >
          {breadcrumb.map((b, idx) => (
            <React.Fragment key={b.id}>
              <span className={idx === breadcrumb.length - 1 ? 'font-medium text-zinc-200' : ''}>
                {b.label}
              </span>
              {idx < breadcrumb.length - 1 ? <span className="text-zinc-600">/</span> : null}
            </React.Fragment>
          ))}
        </div>
      ) : null}

      <div
        role="listbox"
        aria-label="Hierarchy level cards"
        className="flex-1 space-y-1 overflow-y-auto py-1 pr-1"
      >
        {enabledLevels.map((lvl, idx) => {
          const LevelIcon = LEVEL_ICONS[lvl.key] ?? Layers;
          const disabledReason = getLevelDisabledReason(lvl, lvl.count, nodes, levels);
          const isDisabled = disabledReason !== null;
          const countLabel =
            lvl.maxCount !== null && lvl.maxCount !== undefined
              ? `${lvl.count}/${lvl.maxCount}`
              : String(lvl.count);
          const isSelected = selectedLevel === lvl.key;
          const isHovered = hoveredLevel === lvl.key;
          const levelStatus = statusByLevel.get(lvl.key);
          const needsFirstNode = !lvl.optional && lvl.count === 0 && !isDisabled;

          return (
            <div
              key={lvl.key}
              ref={(el) => {
                itemRefs.current[idx] = el;
              }}
              role="option"
              aria-selected={isSelected}
              tabIndex={idx === rovingIdx ? 0 : -1}
              aria-disabled={isDisabled}
              title={disabledReason ?? `Drag, click to focus, or press Enter to add ${lvl.label}`}
              draggable={!isDisabled}
              onMouseEnter={() => onHoverLevel?.(lvl.key)}
              onMouseLeave={() => onHoverLevel?.(null)}
              onClick={() => {
                setRovingIdx(idx);
                if (lvl.count > 0) onFocusLevel?.(lvl.key);
              }}
              onDoubleClick={() => {
                if (lvl.count > 0) onSelectAllLevel?.(lvl.key);
              }}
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
                if (e.key === 'ArrowDown') {
                  e.preventDefault();
                  const next = (idx + 1) % enabledLevels.length;
                  setRovingIdx(next);
                  itemRefs.current[next]?.focus();
                  return;
                }
                if (e.key === 'ArrowUp') {
                  e.preventDefault();
                  const prev = (idx - 1 + enabledLevels.length) % enabledLevels.length;
                  setRovingIdx(prev);
                  itemRefs.current[prev]?.focus();
                  return;
                }
                if (e.key === 'Escape') {
                  onHoverLevel?.(null);
                  return;
                }
                if (!isDisabled && (e.key === 'Enter' || e.key === ' ')) {
                  e.preventDefault();
                  onQuickAdd(lvl.key);
                }
              }}
              className={`group rounded-lg px-2 py-1.5 backdrop-blur-[2px] transition ${
                lvl.optional
                  ? 'border border-dashed border-white/15 bg-transparent'
                  : 'border border-white/15 bg-transparent'
              } ${
                isSelected || isHovered ? 'border-white/40 bg-white/[0.04]' : ''
              } ${
                needsFirstNode ? 'ring-1 ring-white/25 motion-safe:animate-pulse' : ''
              } ${
                isDisabled
                  ? 'cursor-not-allowed opacity-55'
                  : 'cursor-grab hover:border-white/30 hover:bg-white/[0.03] active:cursor-grabbing'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-1.5">
                  <LevelIcon className="h-3.5 w-3.5 shrink-0 text-zinc-400" />
                  <span className="truncate text-xs font-medium text-zinc-100">{lvl.label}</span>
                  {levelStatus === 'blocked' ? (
                    <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-red-400" title="Has blocked nodes" />
                  ) : levelStatus === 'attention' ? (
                    <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-amber-400" title="Needs attention" />
                  ) : null}
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  <span
                    className={`font-mono text-[11px] ${
                      lvl.count === 0 ? 'text-zinc-500' : 'text-zinc-300'
                    }`}
                  >
                    {countLabel}
                  </span>
                  {lvl.key !== 'institution' ? (
                    <button
                      type="button"
                      disabled={isDisabled}
                      aria-disabled={isDisabled}
                      aria-label={isDisabled ? disabledReason ?? `Cannot add ${lvl.label}` : `Add ${lvl.label}`}
                      title={isDisabled ? disabledReason ?? `Add ${lvl.label} unavailable` : `Add ${lvl.label}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        if (!isDisabled) onQuickAdd(lvl.key);
                      }}
                      className={`rounded border p-0.5 transition ${
                        isDisabled
                          ? 'cursor-not-allowed border-white/5 bg-zinc-900/40 text-zinc-600'
                          : 'border-white/10 bg-zinc-900 text-zinc-300 hover:border-white/30 hover:text-white'
                      }`}
                    >
                      <Plus className="h-3 w-3" />
                    </button>
                  ) : null}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      <div className="flex items-center justify-between gap-2 px-1 pt-2">
        <div className="flex items-center gap-2 whitespace-nowrap text-[11px] text-zinc-500">
          <span className="inline-block h-2.5 w-4 rounded-sm border border-dashed border-white/35" />
          <span>Dashed = optional</span>
        </div>
        {onFitLevels ? (
          <button
            type="button"
            onClick={onFitLevels}
            title="Fit levels evenly"
            className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-mono text-[10px] text-zinc-400 hover:bg-white/5 hover:text-zinc-100"
          >
            <LayoutGrid className="h-3 w-3" />
            Fit
          </button>
        ) : null}
      </div>
    </aside>
  );
}
