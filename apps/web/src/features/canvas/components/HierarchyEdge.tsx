'use client';

import * as React from 'react';
import { BaseEdge, EdgeLabelRenderer, type EdgeProps } from '@xyflow/react';
import { AlertTriangle, CheckCircle2, Plus, XCircle } from 'lucide-react';
import { buildEdgePath, type EdgeStyleMode } from '../model/edge-path';

export interface HierarchyEdgeData {
  optional?: boolean;
  skippedLevels?: { key: string; label: string }[];
  childStatus?: 'complete' | 'attention' | 'blocked';
  parentLabel?: string;
  childLabel?: string;
  relationshipText?: string;
  isSelectedPath?: boolean;
  isDimmed?: boolean;
  isGhost?: boolean;
  readOnly?: boolean;
  simplified?: boolean;
  busY?: number;
  edgeMode?: EdgeStyleMode;
  onOpenAddSkipped?: (parentId: string, levelKey: string) => void;
}

const STATUS_STROKE: Record<'complete' | 'attention' | 'blocked', string> = {
  complete: 'var(--edge-status-complete)',
  attention: 'var(--edge-status-attention)',
  blocked: 'var(--edge-status-blocked)',
};

const STATUS_TEXT: Record<'complete' | 'attention' | 'blocked', string> = {
  complete: 'Ready',
  attention: 'Needs attention',
  blocked: 'Blocked',
};

export const HierarchyEdge = React.memo(function HierarchyEdge({
  id,
  source,
  sourceX,
  sourceY,
  targetX,
  targetY,
  data,
}: EdgeProps) {
  const [hovered, setHovered] = React.useState(false);
  const [focused, setFocused] = React.useState(false);
  const d = (data ?? {}) as HierarchyEdgeData;

  const { path, labelX, labelY, statusSegmentPath } = React.useMemo(
    () =>
      buildEdgePath({
        sourceX,
        sourceY,
        targetX,
        targetY,
        busY: d.busY,
        mode: d.edgeMode ?? 'curved',
      }),
    [sourceX, sourceY, targetX, targetY, d.busY, d.edgeMode],
  );

  const isHighlighted = Boolean(d.isSelectedPath || hovered || focused);
  const hasSkipped = Boolean(d.skippedLevels && d.skippedLevels.length > 0);
  const isGhost = Boolean(d.isGhost);
  const isOptional = Boolean(d.optional);

  let stroke = 'var(--edge-color-required)';
  if (isGhost) {
    stroke = 'var(--edge-color-ghost)';
  } else if (isHighlighted) {
    stroke = 'var(--edge-color-highlight)';
  } else if (d.isDimmed) {
    stroke = 'var(--edge-color-dimmed)';
  } else if (hasSkipped) {
    stroke = 'var(--edge-color-skipped)';
  } else if (isOptional) {
    stroke = 'var(--edge-color-optional)';
  }

  let dashArray: string | undefined;
  if (isGhost || isOptional) {
    dashArray = 'var(--edge-dash-optional)';
  } else if (hasSkipped) {
    dashArray = 'var(--edge-dash-skipped)';
  }

  const animateFlow =
    !d.simplified && (isGhost || (Boolean(d.isSelectedPath) && Boolean(dashArray)));

  const statusStroke = d.childStatus ? STATUS_STROKE[d.childStatus] : undefined;
  const showInteractive = !d.readOnly && !d.simplified;
  const showTooltip = showInteractive && (hovered || focused) && Boolean(d.parentLabel || d.childLabel);

  return (
    <g
      data-edge-variant={
        isGhost
          ? 'ghost'
          : hasSkipped
            ? 'skipped'
            : isOptional
              ? 'optional'
              : 'required'
      }
      data-edge-selected={d.isSelectedPath ? 'true' : 'false'}
      onMouseEnter={() => {
        if (!d.readOnly) setHovered(true);
      }}
      onMouseLeave={() => setHovered(false)}
    >
      <BaseEdge
        id={id}
        path={path}
        className={animateFlow ? 'slotly-edge-animated' : undefined}
        style={{
          stroke,
          strokeWidth: isHighlighted
            ? 'var(--edge-width-highlight)'
            : 'var(--edge-width)',
          strokeDasharray: dashArray,
          strokeLinecap: 'round',
          strokeLinejoin: 'round',
          opacity: isGhost ? 0.72 : 1,
          transition: 'stroke 150ms ease, stroke-width 150ms ease, opacity 150ms ease',
        }}
      />

      {!d.simplified && statusStroke && !isGhost ? (
        <path
          d={statusSegmentPath}
          fill="none"
          stroke={statusStroke}
          strokeWidth={isHighlighted ? 2.25 : 1.75}
          strokeLinecap="round"
          opacity={d.isDimmed ? 0.35 : 0.9}
          pointerEvents="none"
        />
      ) : null}

      {!d.simplified ? (
        <circle
          cx={targetX}
          cy={targetY}
          r={2}
          fill={statusStroke && !isGhost ? statusStroke : stroke}
          opacity={d.isDimmed ? 0.35 : 0.95}
          pointerEvents="none"
        />
      ) : null}

      {!d.readOnly ? (
        <path
          d={path}
          fill="none"
          stroke="transparent"
          strokeWidth={16}
          tabIndex={0}
          role="button"
          aria-label={`${d.parentLabel ?? 'Parent'} to ${d.childLabel ?? 'Child'}${
            hasSkipped && d.skippedLevels
              ? `, skips ${d.skippedLevels.map((s) => s.label).join(', ')}`
              : ''
          }${d.relationshipText ? `, ${d.relationshipText}` : ''}`}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          className="cursor-pointer focus:outline-none"
        />
      ) : null}

      {showInteractive && hasSkipped && d.skippedLevels ? (
        <EdgeLabelRenderer>
          <div
            style={{
              position: 'absolute',
              transform: `translate(-50%, -50%) translate(${labelX}px, ${labelY}px)`,
              pointerEvents: 'all',
            }}
            className="nodrag nopan"
          >
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                const first = d.skippedLevels?.[0];
                if (first) d.onOpenAddSkipped?.(source, first.key);
              }}
              title={`Add skipped level: ${d.skippedLevels.map((s) => s.label).join(', ')}`}
              className="inline-flex items-center gap-1 rounded-full border border-white/15 bg-zinc-950/95 px-2 py-0.5 font-mono text-[10px] text-zinc-400 shadow-md transition hover:border-white/35 hover:text-zinc-100"
            >
              <Plus className="h-2.5 w-2.5" />
              <span>
                {d.skippedLevels.length === 1
                  ? `skips ${d.skippedLevels[0]!.label}`
                  : `skips ${d.skippedLevels.length} levels`}
              </span>
            </button>
          </div>
        </EdgeLabelRenderer>
      ) : null}

      {showTooltip ? (
        <EdgeLabelRenderer>
          <div
            role="tooltip"
            style={{
              position: 'absolute',
              transform: `translate(-50%, -120%) translate(${labelX}px, ${labelY}px)`,
              pointerEvents: 'none',
            }}
            className="z-40 w-max max-w-xs rounded-lg border border-white/15 bg-zinc-950/95 px-2.5 py-1.5 text-[11px] text-zinc-200 shadow-xl backdrop-blur"
          >
            <div className="flex items-center gap-1.5 font-medium text-zinc-100">
              {d.childStatus === 'complete' ? (
                <CheckCircle2 className="h-3 w-3 shrink-0 text-emerald-400" />
              ) : d.childStatus === 'blocked' ? (
                <XCircle className="h-3 w-3 shrink-0 text-red-400" />
              ) : d.childStatus === 'attention' ? (
                <AlertTriangle className="h-3 w-3 shrink-0 text-amber-400" />
              ) : null}
              <span>
                {d.parentLabel} → {d.childLabel}
              </span>
            </div>
            <div className="mt-0.5 text-[10px] text-zinc-400">
              {d.relationshipText ?? 'Inherits academic scope & timetable defaults'}
              {d.childStatus ? ` · ${STATUS_TEXT[d.childStatus]}` : ''}
            </div>
          </div>
        </EdgeLabelRenderer>
      ) : null}
    </g>
  );
});
