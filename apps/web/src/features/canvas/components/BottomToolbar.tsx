'use client';

import * as React from 'react';
import {
  Check,
  Hand,
  LayoutGrid,
  Lock,
  Maximize2,
  MoreHorizontal,
  MousePointer2,
  Redo2,
  Scan,
  Search,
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
  onAutoLayout,
  onFullscreen,
  onResetLayout,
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
  onAutoLayout: () => void;
  onFullscreen: () => void;
  onResetLayout: () => void;
}) {
  const [menuOpen, setMenuOpen] = React.useState(false);

  return (
    <div
      role="toolbar"
      aria-label="Canvas controls"
      className="relative flex items-center gap-1 rounded-xl border border-white/15 bg-zinc-950/95 px-2 py-1.5 text-xs text-zinc-300 shadow-2xl backdrop-blur"
    >
      <button type="button" title="Undo (Ctrl+Z)" onClick={onUndo} className="rounded p-1.5 hover:bg-white/10">
        <Undo2 className="h-3.5 w-3.5" />
      </button>
      <button type="button" title="Redo (Ctrl+Y)" onClick={onRedo} className="rounded p-1.5 hover:bg-white/10">
        <Redo2 className="h-3.5 w-3.5" />
      </button>

      <span className="mx-1 h-4 w-px bg-white/10" />

      <button
        type="button"
        title="Select"
        onClick={() => onModeChange('select')}
        className={`rounded p-1.5 ${mode === 'select' ? 'bg-white/15 text-white' : 'hover:bg-white/10'}`}
      >
        <MousePointer2 className="h-3.5 w-3.5" />
      </button>
      <button
        type="button"
        title="Pan"
        onClick={() => onModeChange('pan')}
        className={`rounded p-1.5 ${mode === 'pan' ? 'bg-white/15 text-white' : 'hover:bg-white/10'}`}
      >
        <Hand className="h-3.5 w-3.5" />
      </button>
      <button type="button" title="Search nodes (/)" onClick={onSearchOpen} className="rounded p-1.5 hover:bg-white/10">
        <Search className="h-3.5 w-3.5" />
      </button>

      <span className="mx-1 h-4 w-px bg-white/10" />

      <button type="button" title="Zoom out" onClick={onZoomOut} className="rounded p-1.5 hover:bg-white/10">
        <ZoomOut className="h-3.5 w-3.5" />
      </button>
      <span className="min-w-[42px] text-center font-mono text-[11px] text-zinc-200">
        {zoomPercent}%
      </span>
      <button type="button" title="Zoom in" onClick={onZoomIn} className="rounded p-1.5 hover:bg-white/10">
        <ZoomIn className="h-3.5 w-3.5" />
      </button>

      <span className="mx-1 h-4 w-px bg-white/10" />

      <button type="button" title="Fit view" onClick={onFitView} className="rounded p-1.5 hover:bg-white/10">
        <Scan className="h-3.5 w-3.5" />
      </button>
      <button type="button" title="Auto layout" onClick={onAutoLayout} className="rounded p-1.5 hover:bg-white/10">
        <LayoutGrid className="h-3.5 w-3.5" />
      </button>
      <button
        type="button"
        title={lockRows ? 'Unlock level rows' : 'Lock to level rows'}
        aria-pressed={lockRows}
        onClick={onToggleLockRows}
        className={`rounded p-1.5 ${lockRows ? 'bg-white/15 text-white' : 'hover:bg-white/10'}`}
      >
        {lockRows ? <Lock className="h-3.5 w-3.5" /> : <Unlock className="h-3.5 w-3.5" />}
      </button>
      <button type="button" title="Fullscreen" onClick={onFullscreen} className="rounded p-1.5 hover:bg-white/10">
        <Maximize2 className="h-3.5 w-3.5" />
      </button>

      <button
        type="button"
        title="More options"
        onClick={() => setMenuOpen((o) => !o)}
        className="rounded p-1.5 hover:bg-white/10"
      >
        <MoreHorizontal className="h-3.5 w-3.5" />
      </button>

      {menuOpen ? (
        <div className="absolute bottom-12 right-0 w-48 rounded-lg border border-white/15 bg-zinc-950 p-1 shadow-xl">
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
          <div className="my-1 h-px bg-white/10" />
          <button
            type="button"
            onClick={() => {
              setMenuOpen(false);
              onResetLayout();
            }}
            className="w-full rounded px-2.5 py-1.5 text-left text-xs text-zinc-300 hover:bg-white/10"
          >
            Reset auto layout
          </button>
        </div>
      ) : null}
    </div>
  );
}
