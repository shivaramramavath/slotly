'use client';

import * as React from 'react';
import { Keyboard, Search, X } from 'lucide-react';
import {
  CANVAS_SHORTCUTS,
  formatShortcutKeys,
  isMacPlatform,
  type ShortcutCategory,
} from '../model/keyboard-shortcuts';

const CATEGORY_ORDER: ShortcutCategory[] = [
  'Selection',
  'Node operations',
  'Clipboard',
  'History',
  'Navigation',
  'Editing',
];

export interface ShortcutsDialogProps {
  open: boolean;
  onClose: () => void;
}

export function ShortcutsDialog({ open, onClose }: ShortcutsDialogProps) {
  const [query, setQuery] = React.useState('');
  const mac = React.useMemo(() => isMacPlatform(), []);

  if (!open) return null;

  const q = query.trim().toLowerCase();
  const filtered = CANVAS_SHORTCUTS.filter(
    (s) =>
      !q ||
      s.label.toLowerCase().includes(q) ||
      s.category.toLowerCase().includes(q) ||
      formatShortcutKeys(s, mac).toLowerCase().includes(q),
  );

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="shortcuts-dialog-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="flex max-h-[80vh] w-full max-w-xl flex-col rounded-xl border border-slotly-border bg-slotly-surface shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-slotly-border px-4 py-3">
          <div className="flex items-center gap-2">
            <Keyboard className="h-4 w-4 text-slotly-yellow" />
            <h2 id="shortcuts-dialog-title" className="text-sm font-semibold text-slotly-textPrimary">
              Keyboard shortcuts
            </h2>
          </div>
          <button
            type="button"
            aria-label="Close shortcuts dialog"
            onClick={onClose}
            className="rounded p-1 text-zinc-400 hover:bg-white/10 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="border-b border-slotly-border px-4 py-2.5">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-zinc-500" />
            <input
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search shortcuts..."
              className="w-full rounded-lg border border-slotly-border bg-slotly-bg py-1.5 pl-8 pr-3 text-xs text-zinc-100 focus:border-white/35 focus:outline-none"
            />
          </div>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-4">
          {CATEGORY_ORDER.map((cat) => {
            const items = filtered.filter((s) => s.category === cat);
            if (items.length === 0) return null;
            return (
              <div key={cat} className="space-y-1.5">
                <div className="font-mono text-[10px] uppercase tracking-wider text-slotly-textSecondary">
                  {cat}
                </div>
                <div className="divide-y divide-white/[0.06] rounded-lg border border-slotly-border bg-slotly-bg/60">
                  {items.map((item) => (
                    <div
                      key={item.id}
                      className="flex items-center justify-between gap-3 px-3 py-2 text-xs"
                    >
                      <span className="text-zinc-200">{item.label}</span>
                      <kbd className="rounded border border-slotly-border bg-slotly-elevated px-2 py-0.5 font-mono text-[11px] text-zinc-300">
                        {formatShortcutKeys(item, mac)}
                      </kbd>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
          {filtered.length === 0 ? (
            <p className="py-6 text-center text-xs text-slotly-textSecondary">
              No shortcuts match &ldquo;{query}&rdquo;.
            </p>
          ) : null}
        </div>
      </div>
    </div>
  );
}
