'use client';

import * as React from 'react';
import { Check, ChevronsUpDown, Plus, Search, X } from 'lucide-react';
import { cn } from '@/shared/lib/cn';

export interface ComboboxOption {
  value: string;
  label: string;
  subtitle?: string;
  meta?: string;
  group?: string;
  disabled?: boolean;
  disabledReason?: string;
}

export interface ComboboxProps {
  value: string | null | undefined;
  onChange: (value: string) => void;
  options: readonly ComboboxOption[];
  placeholder?: string;
  searchPlaceholder?: string;
  emptyText?: string;
  disabled?: boolean;
  allowClear?: boolean;
  clearLabel?: string;
  addNewLabel?: string;
  onAddNew?: (query: string) => void;
  className?: string;
  'aria-label'?: string;
}

export function Combobox({
  value,
  onChange,
  options,
  placeholder = 'Select an option',
  searchPlaceholder = 'Search...',
  emptyText = 'No matching options',
  disabled = false,
  allowClear = false,
  clearLabel = 'Clear selection',
  addNewLabel,
  onAddNew,
  className,
  'aria-label': ariaLabel,
}: ComboboxProps) {
  const [open, setOpen] = React.useState(false);
  const [query, setQuery] = React.useState('');
  const [activeIndex, setActiveIndex] = React.useState(0);
  const containerRef = React.useRef<HTMLDivElement>(null);
  const inputRef = React.useRef<HTMLInputElement>(null);
  const listboxId = React.useId();

  const selected = React.useMemo(
    () => options.find((opt) => opt.value === value) ?? null,
    [options, value],
  );

  const filtered = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [...options];
    return options.filter(
      (opt) =>
        opt.label.toLowerCase().includes(q) ||
        (opt.subtitle?.toLowerCase().includes(q) ?? false) ||
        (opt.meta?.toLowerCase().includes(q) ?? false) ||
        (opt.group?.toLowerCase().includes(q) ?? false),
    );
  }, [options, query]);

  const enabledOptions = React.useMemo(
    () => filtered.filter((opt) => !opt.disabled),
    [filtered],
  );

  React.useEffect(() => {
    if (!open) {
      setQuery('');
      return;
    }
    setActiveIndex(0);
    const id = window.setTimeout(() => inputRef.current?.focus(), 0);
    return () => window.clearTimeout(id);
  }, [open]);

  React.useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      if (!containerRef.current?.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    return () => document.removeEventListener('mousedown', onPointerDown);
  }, [open]);

  const grouped = React.useMemo(() => {
    const groups: { name: string | null; items: ComboboxOption[] }[] = [];
    const map = new Map<string | null, ComboboxOption[]>();
    for (const item of filtered) {
      const key = item.group ?? null;
      const list = map.get(key) ?? [];
      list.push(item);
      if (!map.has(key)) {
        map.set(key, list);
        groups.push({ name: key, items: list });
      }
    }
    return groups;
  }, [filtered]);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      setOpen(false);
      return;
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (enabledOptions.length === 0) return;
      setActiveIndex((idx) => (idx + 1) % enabledOptions.length);
      return;
    }
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (enabledOptions.length === 0) return;
      setActiveIndex((idx) => (idx - 1 + enabledOptions.length) % enabledOptions.length);
      return;
    }
    if (e.key === 'Enter') {
      e.preventDefault();
      const target = enabledOptions[activeIndex];
      if (target) {
        onChange(target.value);
        setOpen(false);
      }
    }
  };

  return (
    <div ref={containerRef} className={cn('relative w-full', className)}>
      <div className="flex items-center gap-1">
        <button
          type="button"
          role="combobox"
          aria-expanded={open}
          aria-controls={listboxId}
          aria-label={ariaLabel ?? placeholder}
          disabled={disabled}
          onClick={() => setOpen((v) => !v)}
          className={cn(
            'flex h-8 w-full items-center justify-between gap-2 rounded-md border border-white/15 bg-zinc-950 px-2.5 text-left text-xs text-zinc-100 transition hover:border-white/30 focus:border-white/40 focus:outline-none disabled:cursor-not-allowed disabled:opacity-50',
          )}
        >
          <span className={cn('truncate', !selected && 'text-zinc-500')}>
            {selected ? selected.label : placeholder}
          </span>
          <ChevronsUpDown className="h-3.5 w-3.5 shrink-0 text-zinc-500" />
        </button>
        {allowClear && value ? (
          <button
            type="button"
            aria-label={clearLabel}
            title={clearLabel}
            onClick={() => onChange('')}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-white/15 bg-zinc-950 text-zinc-400 transition hover:border-white/30 hover:text-zinc-100"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        ) : null}
      </div>

      {open ? (
        <div
          id={listboxId}
          role="listbox"
          onKeyDown={handleKeyDown}
          className="absolute left-0 right-0 top-full z-50 mt-1 overflow-hidden rounded-lg border border-white/15 bg-[#0d0d10] shadow-2xl"
        >
          <div className="flex items-center gap-2 border-b border-white/10 px-2.5 py-1.5">
            <Search className="h-3.5 w-3.5 shrink-0 text-zinc-500" />
            <input
              ref={inputRef}
              type="text"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setActiveIndex(0);
              }}
              placeholder={searchPlaceholder}
              className="w-full bg-transparent text-xs text-zinc-100 placeholder:text-zinc-500 focus:outline-none"
            />
          </div>

          <div className="max-h-56 overflow-y-auto p-1">
            {filtered.length === 0 ? (
              <div className="px-2.5 py-4 text-center text-xs text-zinc-500">{emptyText}</div>
            ) : (
              grouped.map((group) => (
                <div key={group.name ?? '__default__'} className="mb-1 last:mb-0">
                  {group.name ? (
                    <div className="px-2 py-1 font-mono text-[10px] uppercase tracking-wider text-zinc-500">
                      {group.name}
                    </div>
                  ) : null}
                  {group.items.map((opt) => {
                    const isSelected = opt.value === value;
                    const enabledIdx = opt.disabled
                      ? -1
                      : enabledOptions.findIndex((o) => o.value === opt.value);
                    const isActive = enabledIdx >= 0 && enabledIdx === activeIndex;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        role="option"
                        aria-selected={isSelected}
                        disabled={opt.disabled}
                        onClick={() => {
                          if (opt.disabled) return;
                          onChange(opt.value);
                          setOpen(false);
                        }}
                        className={cn(
                          'flex w-full items-start justify-between gap-2 rounded-md px-2 py-1.5 text-left text-xs transition',
                          opt.disabled
                            ? 'cursor-not-allowed text-zinc-500 opacity-60'
                            : isActive
                              ? 'bg-white/10 text-zinc-100'
                              : 'text-zinc-200 hover:bg-white/5',
                        )}
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <Check
                              className={cn(
                                'h-3 w-3 shrink-0',
                                isSelected ? 'text-zinc-100 opacity-100' : 'opacity-0',
                              )}
                            />
                            <span className="truncate font-medium">{opt.label}</span>
                          </div>
                          {opt.subtitle ? (
                            <div className="pl-4.5 text-[11px] text-zinc-400">{opt.subtitle}</div>
                          ) : null}
                        </div>
                        {opt.disabled && opt.disabledReason ? (
                          <span className="shrink-0 rounded bg-red-500/10 px-1.5 py-0.5 font-mono text-[10px] text-red-400">
                            {opt.disabledReason}
                          </span>
                        ) : opt.meta ? (
                          <span className="shrink-0 font-mono text-[10px] text-zinc-400">
                            {opt.meta}
                          </span>
                        ) : null}
                      </button>
                    );
                  })}
                </div>
              ))
            )}
            {onAddNew ? (
              <div className="mt-1 border-t border-white/10 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    onAddNew(query.trim());
                    setOpen(false);
                  }}
                  className="flex w-full items-center gap-1.5 rounded-md px-2 py-1.5 text-left text-xs font-medium text-zinc-200 hover:bg-white/10"
                >
                  <Plus className="h-3.5 w-3.5 text-zinc-400" />
                  <span>
                    {query.trim()
                      ? `${addNewLabel ?? 'Add'} "${query.trim()}"`
                      : addNewLabel ?? 'Add new'}
                  </span>
                </button>
              </div>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}
