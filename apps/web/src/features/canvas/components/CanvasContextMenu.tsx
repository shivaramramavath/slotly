'use client';

import * as React from 'react';
import {
  ClipboardPaste,
  Copy,
  Edit3,
  Maximize,
  Network,
  Plus,
  Scan,
  Sliders,
  Trash2,
} from 'lucide-react';

export type ContextMenuTarget =
  | { kind: 'node'; nodeId: string; x: number; y: number; isRoot: boolean; label: string }
  | { kind: 'edge'; edgeId: string; x: number; y: number; source: string; target: string }
  | { kind: 'canvas'; x: number; y: number };

export interface CanvasContextMenuProps {
  target: ContextMenuTarget | null;
  locked: boolean;
  canPaste: boolean;
  onClose: () => void;
  onConfigureNode: (nodeId: string) => void;
  onRenameNode: (nodeId: string) => void;
  onDuplicateNode: (nodeId: string) => void;
  onCopyNode: (nodeId: string) => void;
  onDeleteNode: (nodeId: string) => void;
  onSelectConnected: (nodeId: string) => void;
  onFitNode: (nodeId: string) => void;
  onAddChildNode: (nodeId: string) => void;
  onInspectEdge: (source: string) => void;
  onDeleteEdge: (targetNodeId: string) => void;
  onPaste: () => void;
  onSelectAll: () => void;
  onFitView: () => void;
  onResetZoom: () => void;
  onAddSection: () => void;
}

export function CanvasContextMenu({
  target,
  locked,
  canPaste,
  onClose,
  onConfigureNode,
  onRenameNode,
  onDuplicateNode,
  onCopyNode,
  onDeleteNode,
  onSelectConnected,
  onFitNode,
  onAddChildNode,
  onInspectEdge,
  onDeleteEdge,
  onPaste,
  onSelectAll,
  onFitView,
  onResetZoom,
  onAddSection,
}: CanvasContextMenuProps) {
  if (!target) return null;

  const itemCls =
    'flex w-full items-center justify-between gap-3 rounded-md px-2.5 py-1.5 text-left text-xs text-zinc-200 hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-40';

  return (
    <div
      role="menu"
      aria-label="Canvas context menu"
      style={{ left: target.x, top: target.y }}
      className="fixed z-50 w-56 rounded-xl border border-slotly-border bg-slotly-surface p-1.5 shadow-2xl"
      onMouseLeave={onClose}
    >
      {target.kind === 'node' && (
        <>
          <div className="px-2.5 py-1 font-mono text-[10px] uppercase tracking-wider text-slotly-textSecondary">
            {target.label}
          </div>
          <button
            type="button"
            role="menuitem"
            className={itemCls}
            onClick={() => {
              onConfigureNode(target.nodeId);
              onClose();
            }}
          >
            <span className="flex items-center gap-2">
              <Sliders className="h-3.5 w-3.5 text-zinc-400" />
              Configure node
            </span>
            <span className="font-mono text-[10px] text-zinc-500">Enter</span>
          </button>
          <button
            type="button"
            role="menuitem"
            disabled={locked || target.isRoot}
            className={itemCls}
            onClick={() => {
              onRenameNode(target.nodeId);
              onClose();
            }}
          >
            <span className="flex items-center gap-2">
              <Edit3 className="h-3.5 w-3.5 text-zinc-400" />
              Rename
            </span>
            <span className="font-mono text-[10px] text-zinc-500">F2</span>
          </button>
          <button
            type="button"
            role="menuitem"
            disabled={locked}
            className={itemCls}
            onClick={() => {
              onAddChildNode(target.nodeId);
              onClose();
            }}
          >
            <span className="flex items-center gap-2">
              <Plus className="h-3.5 w-3.5 text-zinc-400" />
              Add child node
            </span>
          </button>
          <button
            type="button"
            role="menuitem"
            className={itemCls}
            onClick={() => {
              onSelectConnected(target.nodeId);
              onClose();
            }}
          >
            <span className="flex items-center gap-2">
              <Network className="h-3.5 w-3.5 text-zinc-400" />
              Select connected
            </span>
          </button>
          <button
            type="button"
            role="menuitem"
            className={itemCls}
            onClick={() => {
              onFitNode(target.nodeId);
              onClose();
            }}
          >
            <span className="flex items-center gap-2">
              <Maximize className="h-3.5 w-3.5 text-zinc-400" />
              Fit to node
            </span>
          </button>
          {!target.isRoot ? (
            <>
              <div className="my-1 h-px bg-slotly-border" />
              <button
                type="button"
                role="menuitem"
                className={itemCls}
                onClick={() => {
                  onCopyNode(target.nodeId);
                  onClose();
                }}
              >
                <span className="flex items-center gap-2">
                  <Copy className="h-3.5 w-3.5 text-zinc-400" />
                  Copy
                </span>
                <span className="font-mono text-[10px] text-zinc-500">Ctrl+C</span>
              </button>
              <button
                type="button"
                role="menuitem"
                disabled={locked}
                className={itemCls}
                onClick={() => {
                  onDuplicateNode(target.nodeId);
                  onClose();
                }}
              >
                <span className="flex items-center gap-2">
                  <Copy className="h-3.5 w-3.5 text-zinc-400" />
                  Duplicate
                </span>
                <span className="font-mono text-[10px] text-zinc-500">Ctrl+D</span>
              </button>
              <button
                type="button"
                role="menuitem"
                disabled={locked}
                className={`${itemCls} text-red-400 hover:bg-red-500/15`}
                onClick={() => {
                  onDeleteNode(target.nodeId);
                  onClose();
                }}
              >
                <span className="flex items-center gap-2">
                  <Trash2 className="h-3.5 w-3.5" />
                  Delete
                </span>
                <span className="font-mono text-[10px]">Del</span>
              </button>
            </>
          ) : null}
        </>
      )}

      {target.kind === 'edge' && (
        <>
          <button
            type="button"
            role="menuitem"
            className={itemCls}
            onClick={() => {
              onInspectEdge(target.source);
              onClose();
            }}
          >
            <span className="flex items-center gap-2">
              <Sliders className="h-3.5 w-3.5 text-zinc-400" />
              Inspect parent node
            </span>
          </button>
          <button
            type="button"
            role="menuitem"
            disabled={locked}
            className={`${itemCls} text-red-400 hover:bg-red-500/15`}
            onClick={() => {
              onDeleteEdge(target.target);
              onClose();
            }}
          >
            <span className="flex items-center gap-2">
              <Trash2 className="h-3.5 w-3.5" />
              Delete connection
            </span>
          </button>
        </>
      )}

      {target.kind === 'canvas' && (
        <>
          <button
            type="button"
            role="menuitem"
            disabled={locked}
            className={itemCls}
            onClick={() => {
              onAddSection();
              onClose();
            }}
          >
            <span className="flex items-center gap-2">
              <Plus className="h-3.5 w-3.5 text-zinc-400" />
              Add section
            </span>
          </button>
          <button
            type="button"
            role="menuitem"
            disabled={locked || !canPaste}
            className={itemCls}
            onClick={() => {
              onPaste();
              onClose();
            }}
          >
            <span className="flex items-center gap-2">
              <ClipboardPaste className="h-3.5 w-3.5 text-zinc-400" />
              Paste
            </span>
            <span className="font-mono text-[10px] text-zinc-500">Ctrl+V</span>
          </button>
          <div className="my-1 h-px bg-slotly-border" />
          <button
            type="button"
            role="menuitem"
            className={itemCls}
            onClick={() => {
              onSelectAll();
              onClose();
            }}
          >
            <span>Select all nodes</span>
            <span className="font-mono text-[10px] text-zinc-500">Ctrl+A</span>
          </button>
          <button
            type="button"
            role="menuitem"
            className={itemCls}
            onClick={() => {
              onFitView();
              onClose();
            }}
          >
            <span className="flex items-center gap-2">
              <Scan className="h-3.5 w-3.5 text-zinc-400" />
              Fit view
            </span>
            <span className="font-mono text-[10px] text-zinc-500">0</span>
          </button>
          <button
            type="button"
            role="menuitem"
            className={itemCls}
            onClick={() => {
              onResetZoom();
              onClose();
            }}
          >
            <span>Zoom to 100%</span>
            <span className="font-mono text-[10px] text-zinc-500">1</span>
          </button>
        </>
      )}
    </div>
  );
}
