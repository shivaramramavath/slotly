'use client';

import * as React from 'react';
import {
  Check,
  Focus,
  Grid3X3,
  Hand,
  HelpCircle,
  Keyboard,
  LayoutGrid,
  Lock,
  Maximize2,
  MoreHorizontal,
  MousePointer2,
  Redo2,
  Scan,
  Search,
  Shield,
  Undo2,
  Unlock,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type { EdgeStyleMode } from '../model/edge-path';

export function BottomToolbar({
  mode,
  lockRows,
  edgeMode,
  zoomPercent,
  onModeChange,
  onToggleLockRows,
  onEdgeModeChange,
  onUndo,
  onRedo,
  onSearchOpen,
  onZoomOut,
  onZoomIn,
  onFitView,
  onFitSelected,
  onAutoLayout,
  onFullscreen,
  snapToGrid = true,
  onToggleGrid,
  canvasLocked = false,
  onToggleCanvasLock,
  onOpenShortcuts,
}: {
  mode: 'select' | 'pan';
  lockRows: boolean;
  edgeMode: EdgeStyleMode;
  zoomPercent: number;
  onModeChange: (m: 'select' | 'pan') => void;
  onToggleLockRows: () => void;
  onEdgeModeChange: (m: EdgeStyleMode) => void;
  onUndo: () => void;
  onRedo: () => void;
  onSearchOpen: () => void;
  onZoomOut: () => void;
  onZoomIn: () => void;
  onFitView: () => void;
  onFitSelected?: () => void;
  onAutoLayout: () => void;
  onFullscreen: () => void;
  snapToGrid?: boolean;
  onToggleGrid?: () => void;
  canvasLocked?: boolean;
  onToggleCanvasLock?: () => void;
  onOpenShortcuts?: () => void;
}) {
  const [menuOpen, setMenuOpen] = React.useState(false);
  const [helpOpen, setHelpOpen] = React.useState(false);

  return (
    <div
      role="toolbar"
      aria-label="Canvas controls"
      className="relative flex items-center gap-1 rounded-xl border border-white/15 bg-zinc-950/95 px-2 py-1.5 text-xs text-zinc-300 shadow-2xl backdrop-blur"
    >
      <div role="group" aria-label="History" className="flex items-center gap-0.5">
        <button
          type="button"
          title="Undo (Ctrl+Z)"
          aria-label="Undo"
          onClick={onUndo}
          className="rounded p-1.5 hover:bg-white/10"
        >
          <Undo2 className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          title="Redo (Ctrl+Y)"
          aria-label="Redo"
          onClick={onRedo}
          className="rounded p-1.5 hover:bg-white/10"
        >
          <Redo2 className="h-3.5 w-3.5" />
        </button>
      </div>

      <span className="mx-1 h-4 w-px bg-white/10" />

      <div role="group" aria-label="Interaction mode" className="flex items-center gap-0.5">
        <button
          type="button"
          title="Select (V)"
          aria-label="Select"
          aria-pressed={mode === 'select'}
          onClick={() => onModeChange('select')}
          className={`rounded p-1.5 ${mode === 'select' ? 'bg-white/15 text-white' : 'hover:bg-white/10'}`}
        >
          <MousePointer2 className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          title="Pan (H)"
          aria-label="Pan"
          aria-pressed={mode === 'pan'}
          onClick={() => onModeChange('pan')}
          className={`rounded p-1.5 ${mode === 'pan' ? 'bg-white/15 text-white' : 'hover:bg-white/10'}`}
        >
          <Hand className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          title="Search nodes (/)"
          aria-label="Search nodes"
          onClick={onSearchOpen}
          className="rounded p-1.5 hover:bg-white/10"
        >
          <Search className="h-3.5 w-3.5" />
        </button>
      </div>

      <span className="mx-1 h-4 w-px bg-white/10" />

      <div role="group" aria-label="Zoom and layout" className="flex items-center gap-0.5">
        <button
          type="button"
          title="Zoom out (-)"
          aria-label="Zoom out"
          onClick={onZoomOut}
          className="rounded p-1.5 hover:bg-white/10"
        >
          <ZoomOut className="h-3.5 w-3.5" />
        </button>
        <span className="min-w-[42px] text-center font-mono text-[11px] text-zinc-200">
          {zoomPercent}%
        </span>
        <button
          type="button"
          title="Zoom in (+)"
          aria-label="Zoom in"
          onClick={onZoomIn}
          className="rounded p-1.5 hover:bg-white/10"
        >
          <ZoomIn className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          title="Fit view (0)"
          aria-label="Fit view"
          onClick={onFitView}
          className="rounded p-1.5 hover:bg-white/10"
        >
          <Scan className="h-3.5 w-3.5" />
        </button>
        {onFitSelected ? (
          <button
            type="button"
            title="Fit selected nodes (Shift+1)"
            aria-label="Fit selected nodes"
            onClick={onFitSelected}
            className="rounded p-1.5 hover:bg-white/10"
          >
            <Focus className="h-3.5 w-3.5" />
          </button>
        ) : null}
        <button
          type="button"
          title="Auto layout (L)"
          aria-label="Auto layout"
          onClick={onAutoLayout}
          className="rounded p-1.5 hover:bg-white/10"
        >
          <LayoutGrid className="h-3.5 w-3.5" />
        </button>
      </div>

      <span className="mx-1 h-4 w-px bg-white/10" />

      <div role="group" aria-label="Canvas options" className="flex items-center gap-0.5">
        {onToggleGrid ? (
          <button
            type="button"
            title={snapToGrid ? 'Disable grid & snap' : 'Enable grid & snap'}
            aria-label="Toggle grid and snap"
            aria-pressed={snapToGrid}
            onClick={onToggleGrid}
            className={`rounded p-1.5 ${snapToGrid ? 'bg-white/15 text-white' : 'hover:bg-white/10'}`}
          >
            <Grid3X3 className="h-3.5 w-3.5" />
          </button>
        ) : null}
        <button
          type="button"
          title={lockRows ? 'Unlock level rows (Y)' : 'Lock to level rows (Y)'}
          aria-label={lockRows ? 'Unlock level rows' : 'Lock to level rows'}
          aria-pressed={lockRows}
          onClick={onToggleLockRows}
          className={`rounded p-1.5 ${lockRows ? 'bg-white/15 text-white' : 'hover:bg-white/10'}`}
        >
          {lockRows ? <Lock className="h-3.5 w-3.5" /> : <Unlock className="h-3.5 w-3.5" />}
        </button>
        {onToggleCanvasLock ? (
          <button
            type="button"
            title={canvasLocked ? 'Unlock canvas edits' : 'Lock canvas edits'}
            aria-label={canvasLocked ? 'Unlock canvas edits' : 'Lock canvas edits'}
            aria-pressed={canvasLocked}
            onClick={onToggleCanvasLock}
            className={`rounded p-1.5 ${canvasLocked ? 'bg-amber-500/20 text-amber-300' : 'hover:bg-white/10'}`}
          >
            <Shield className="h-3.5 w-3.5" />
          </button>
        ) : null}
        <button
          type="button"
          title="Fullscreen (F)"
          aria-label="Fullscreen"
          onClick={onFullscreen}
          className="rounded p-1.5 hover:bg-white/10"
        >
          <Maximize2 className="h-3.5 w-3.5" />
        </button>
        {onOpenShortcuts ? (
          <button
            type="button"
            title="Keyboard shortcuts (?)"
            aria-label="Keyboard shortcuts"
            onClick={onOpenShortcuts}
            className="rounded p-1.5 hover:bg-white/10"
          >
            <Keyboard className="h-3.5 w-3.5" />
          </button>
        ) : null}
        <button
          type="button"
          title="Legend & shortcuts (?)"
          aria-label="Legend and shortcuts"
          aria-expanded={helpOpen}
          onClick={() => {
            setHelpOpen((h) => !h);
            setMenuOpen(false);
          }}
          className={`rounded p-1.5 ${helpOpen ? 'bg-white/15 text-white' : 'hover:bg-white/10'}`}
        >
          <HelpCircle className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          title="Edge style"
          aria-label="Edge style options"
          aria-expanded={menuOpen}
          onClick={() => {
            setMenuOpen((o) => !o);
            setHelpOpen(false);
          }}
          className={`rounded p-1.5 ${menuOpen ? 'bg-white/15 text-white' : 'hover:bg-white/10'}`}
        >
          <MoreHorizontal className="h-3.5 w-3.5" />
        </button>
      </div>

      {helpOpen ? (
        <div
          role="dialog"
          aria-label="Canvas legend and shortcuts"
          className="absolute bottom-12 right-0 w-60 rounded-lg border border-white/15 bg-zinc-950 p-3 shadow-xl"
        >
          <div className="font-mono text-[10px] uppercase tracking-wider text-zinc-400">
            Status legend
          </div>
          <div className="mt-2 space-y-1.5 text-[11px] text-zinc-300">
            <div className="flex items-center gap-2">
              <span className="h-2 w-2 rounded-full bg-emerald-400" />
              <span>Complete (ready)</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="h-2 w-2 rounded-full bg-amber-400" />
              <span>Needs attention</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="h-2 w-2 rounded-full bg-red-400" />
              <span>Blocked</span>
            </div>
          </div>
          <div className="my-2 h-px bg-white/10" />
          <div className="font-mono text-[10px] uppercase tracking-wider text-zinc-400">
            Connections
          </div>
          <div className="mt-1.5 space-y-1 text-[11px] text-zinc-300">
            <div className="flex items-center gap-2">
              <span className="inline-block h-0.5 w-4 bg-zinc-300" />
              <span>Required link</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="inline-block h-0.5 w-4 border-t border-dashed border-zinc-400" />
              <span>Optional link</span>
            </div>
          </div>
          <div className="my-2 h-px bg-white/10" />
          <div className="flex items-center justify-between text-[10px] text-zinc-400">
            <span>Nudge node: Arrows</span>
            <span>Search: /</span>
          </div>
        </div>
      ) : null}

      {menuOpen ? (
        <div className="absolute bottom-12 right-0 w-44 rounded-lg border border-white/15 bg-zinc-950 p-1 shadow-xl">
          <div className="px-2.5 py-1 font-mono text-[10px] uppercase tracking-wider text-zinc-500">
            Edge style
          </div>
          {(
            [
              { id: 'curved', label: 'Curved' },
              { id: 'rounded-tree', label: 'Rounded tree' },
              { id: 'straight', label: 'Straight' },
            ] as const
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => {
                onEdgeModeChange(opt.id);
                setMenuOpen(false);
              }}
              className="flex w-full items-center justify-between rounded px-2.5 py-1.5 text-left text-xs text-zinc-300 hover:bg-white/10"
            >
              <span>{opt.label}</span>
              {edgeMode === opt.id ? <Check className="h-3.5 w-3.5 text-zinc-100" /> : null}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
