'use client';

import * as React from 'react';
import { Handle, Position, type NodeProps } from '@xyflow/react';
import type { HierarchyLevelKey } from '@slotly/ops';
import { AlertTriangle, ChevronDown, ChevronRight, Copy, Plus, Trash2 } from 'lucide-react';

export interface HierarchyNodeData {
  id: string;
  level: HierarchyLevelKey;
  levelLabel?: string;
  nextChildLabel?: string;
  sectionCount?: number;
  subjectCount?: number;
  label: string;
  summary: string;
  status: 'complete' | 'attention' | 'blocked';
  progress: number | null;
  blockingCount: number;
  warningCount: number;
  childCount: number;
  optional: boolean;
  collapsed?: boolean;
  ghost?: boolean;
  readOnly?: boolean;
  dimmed?: boolean;
  dropHighlight?: 'valid' | 'invalid' | null;
  isRenaming?: boolean;
  onRenameCancel?: () => void;
  onAddChild?: (parentId: string, level: HierarchyLevelKey) => void;
  onDuplicate?: (nodeId: string) => void;
  onToggleCollapse?: (nodeId: string) => void;
  onDelete?: (nodeId: string) => void;
  onRename?: (nodeId: string, nextLabel: string) => void;
}

const STATUS_DOT: Record<HierarchyNodeData['status'], { dot: string; label: string }> = {
  complete: { dot: 'bg-emerald-400', label: 'Complete' },
  attention: { dot: 'bg-amber-400', label: 'Attention' },
  blocked: { dot: 'bg-red-400', label: 'Blocked' },
};

export const HierarchyNodeCard = React.memo(function HierarchyNodeCard({
  data,
  selected,
}: NodeProps) {
  const d = data as unknown as HierarchyNodeData;
  const [editing, setEditing] = React.useState(false);
  const [draftLabel, setDraftLabel] = React.useState(d.label);

  React.useEffect(() => {
    setDraftLabel(d.label);
  }, [d.label]);

  React.useEffect(() => {
    if (d.isRenaming && !d.readOnly && d.id !== 'inst') {
      setEditing(true);
    }
  }, [d.isRenaming, d.readOnly, d.id]);

  const isActuallyComplete =
    d.status === 'complete' &&
    d.blockingCount === 0 &&
    d.warningCount === 0 &&
    (d.progress === null || d.progress >= 100);
  const effectiveStatus: HierarchyNodeData['status'] =
    d.status === 'blocked' || d.blockingCount > 0
      ? 'blocked'
      : !isActuallyComplete
        ? 'attention'
        : 'complete';
  const statusMeta = STATUS_DOT[effectiveStatus];
  const isRoot = d.id === 'inst';
  const issueTotal = d.blockingCount + d.warningCount;
  const addChildTooltip = d.nextChildLabel ? `Add ${d.nextChildLabel}` : 'Add child';

  return (
    <div
      className={`group/node relative transition-opacity duration-150 ${
        d.dimmed ? 'opacity-35' : 'opacity-100'
      }`}
      aria-label={`${d.level} ${d.label}, ${statusMeta.label}${
        d.childCount > 0 ? `, ${d.childCount} children` : ''
      }`}
      onDoubleClick={() => {
        if (!d.readOnly && !isRoot) setEditing(true);
      }}
    >
      {selected && !d.ghost && !d.readOnly ? (
        <div
          role="toolbar"
          aria-label="Node actions"
          className="nodrag nopan absolute -top-9 right-0 z-20 flex items-center gap-1 rounded-lg border border-white/15 bg-zinc-950 px-1.5 py-1 shadow-xl"
        >
          <button
            type="button"
            title={addChildTooltip}
            aria-label={addChildTooltip}
            onClick={(e) => {
              e.stopPropagation();
              d.onAddChild?.(d.id, d.level);
            }}
            className="rounded p-1 text-zinc-200 hover:bg-white/10 hover:text-white"
          >
            <Plus className="h-3.5 w-3.5" />
          </button>
          {!isRoot ? (
            <button
              type="button"
              title="Duplicate"
              onClick={(e) => {
                e.stopPropagation();
                d.onDuplicate?.(d.id);
              }}
              className="rounded p-1 text-zinc-300 hover:bg-white/10 hover:text-white"
            >
              <Copy className="h-3.5 w-3.5" />
            </button>
          ) : null}
          {d.childCount > 0 ? (
            <button
              type="button"
              title={d.collapsed ? 'Expand branch' : 'Collapse branch'}
              onClick={(e) => {
                e.stopPropagation();
                d.onToggleCollapse?.(d.id);
              }}
              className="rounded p-1 text-zinc-300 hover:bg-white/10 hover:text-white"
            >
              {d.collapsed ? (
                <ChevronRight className="h-3.5 w-3.5" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5" />
              )}
            </button>
          ) : null}
          {!isRoot ? (
            <button
              type="button"
              title="Delete"
              onClick={(e) => {
                e.stopPropagation();
                d.onDelete?.(d.id);
              }}
              className="rounded p-1 text-red-400 hover:bg-red-500/15"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          ) : null}
        </div>
      ) : null}

      {!d.readOnly ? (
        <Handle
          type="target"
          position={Position.Top}
          tabIndex={0}
          aria-label={`Incoming connection for ${d.label}`}
          className={`!h-2.5 !w-2.5 !rounded-full !border-2 !border-[var(--edge-handle-border)] !bg-[var(--edge-handle-bg)] transition-opacity before:absolute before:-inset-2 before:content-[''] focus:!border-[var(--edge-handle-active)] focus:!opacity-100 ${
            selected ? '!opacity-100' : '!opacity-0 group-hover/node:!opacity-100'
          }`}
        />
      ) : null}

      <div
        className={`w-56 select-none rounded-xl px-3.5 py-2.5 shadow-lg transition ${
          d.ghost
            ? 'border border-dashed border-white/40 bg-white/5'
            : d.dropHighlight === 'valid'
              ? 'border-2 border-emerald-400 bg-emerald-500/10'
              : d.dropHighlight === 'invalid'
                ? 'border-2 border-red-400 bg-red-500/10'
                : selected
                  ? 'border-2 border-white/70 bg-[#141418] ring-2 ring-white/20'
                  : d.optional
                    ? 'border border-dashed border-white/20 bg-[#111114] hover:border-white/35'
                    : 'border border-white/15 bg-[#111114] hover:border-white/35'
        }`}
      >
        <div className="flex items-center justify-between gap-2">
          <span className="font-mono text-[11px] uppercase tracking-wider text-zinc-300">
            {d.levelLabel ?? d.level}
          </span>
          <div className="flex items-center gap-1.5">
            {!d.ghost && !d.readOnly && d.nextChildLabel ? (
              <button
                type="button"
                title={addChildTooltip}
                aria-label={addChildTooltip}
                onClick={(e) => {
                  e.stopPropagation();
                  d.onAddChild?.(d.id, d.level);
                }}
                className={`nodrag nopan inline-flex h-5 w-5 items-center justify-center rounded border border-white/15 bg-zinc-900 text-zinc-200 transition-opacity hover:border-white/40 hover:bg-white/15 hover:text-white focus:opacity-100 ${
                  selected ? 'opacity-100' : 'opacity-0 group-hover/node:opacity-100'
                }`}
              >
                <Plus className="h-3 w-3" />
              </button>
            ) : null}
            {issueTotal > 0 ? (
              <span
                className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-mono text-[10px] ${
                  d.blockingCount > 0
                    ? 'bg-red-500/15 text-red-400'
                    : 'bg-amber-500/15 text-amber-400'
                }`}
              >
                <AlertTriangle className="h-2.5 w-2.5" />
                {issueTotal}
              </span>
            ) : null}
            <span
              className={`h-2 w-2 rounded-full ${statusMeta.dot}`}
              title={statusMeta.label}
            />
          </div>
        </div>

        {editing ? (
          <input
            autoFocus
            value={draftLabel}
            onChange={(e) => setDraftLabel(e.target.value)}
            onBlur={() => {
              setEditing(false);
              d.onRenameCancel?.();
              if (draftLabel.trim() && draftLabel.trim() !== d.label) {
                d.onRename?.(d.id, draftLabel.trim());
              }
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                setEditing(false);
                d.onRenameCancel?.();
                if (draftLabel.trim() && draftLabel.trim() !== d.label) {
                  d.onRename?.(d.id, draftLabel.trim());
                }
              } else if (e.key === 'Escape') {
                setEditing(false);
                d.onRenameCancel?.();
                setDraftLabel(d.label);
              }
            }}
            className="nodrag mt-1 w-full rounded border border-white/40 bg-zinc-950 px-1.5 py-0.5 text-sm font-medium text-zinc-100 focus:outline-none"
          />
        ) : (
          <div
            title={d.label}
            className="mt-0.5 line-clamp-2 break-words text-[15px] font-semibold leading-snug text-zinc-50"
          >
            {d.label}
          </div>
        )}

        <div className="mt-0.5 truncate text-xs text-zinc-300">{d.summary}</div>

        {d.sectionCount !== undefined || d.subjectCount !== undefined ? (
          <div className="mt-1.5 flex items-center gap-2 font-mono text-[11px] text-zinc-300">
            {d.sectionCount !== undefined ? (
              <span>
                {d.sectionCount} {d.sectionCount === 1 ? 'section' : 'sections'}
              </span>
            ) : null}
            {d.sectionCount !== undefined && d.subjectCount !== undefined ? (
              <span className="text-zinc-600">·</span>
            ) : null}
            {d.subjectCount !== undefined ? (
              <span>
                {d.subjectCount} {d.subjectCount === 1 ? 'subject' : 'subjects'}
              </span>
            ) : null}
          </div>
        ) : null}

        <div className="mt-2 h-1 w-full overflow-hidden rounded-full bg-zinc-800">
          <div
            className={`h-full transition-all ${
              effectiveStatus === 'blocked'
                ? 'bg-red-400'
                : effectiveStatus === 'attention'
                  ? 'bg-amber-400'
                  : 'bg-emerald-400'
            }`}
            style={{ width: `${d.progress ?? 0}%` }}
          />
        </div>
      </div>

      {d.collapsed && d.childCount > 0 ? (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            d.onToggleCollapse?.(d.id);
          }}
          className="nodrag nopan mt-1.5 flex w-full items-center justify-center rounded-full border border-white/15 bg-zinc-900 px-2.5 py-0.5 font-mono text-[10px] text-zinc-300 hover:border-white/40 hover:text-white"
        >
          +{d.childCount} children
        </button>
      ) : null}

      {!d.readOnly ? (
        <Handle
          type="source"
          position={Position.Bottom}
          tabIndex={0}
          aria-label={`Outgoing connection from ${d.label}`}
          className={`!h-2.5 !w-2.5 !rounded-full !border-2 !border-[var(--edge-handle-border)] !bg-[var(--edge-handle-bg)] transition-opacity before:absolute before:-inset-2 before:content-[''] focus:!border-[var(--edge-handle-active)] focus:!opacity-100 ${
            selected ? '!opacity-100' : '!opacity-0 group-hover/node:!opacity-100'
          }`}
        />
      ) : null}
    </div>
  );
});
