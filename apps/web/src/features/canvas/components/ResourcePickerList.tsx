'use client';

import * as React from 'react';
import { Search } from 'lucide-react';
import { Combobox } from '@/shared/ui/combobox';
import { Skeleton } from '@/shared/ui/skeleton';
import type { IResourcePickerAdapter, ResourceFilterState } from '../model/resource-picker';
import { formatRoomType } from '../model/drop-rules';

export function ResourcePickerList({
  adapter,
  loading = false,
}: {
  adapter: IResourcePickerAdapter;
  loading?: boolean;
}) {
  const [filter, setFilter] = React.useState<ResourceFilterState>({
    search: '',
    department: '',
    roomType: '',
  });

  const departments = React.useMemo(() => adapter.getDepartments(), [adapter]);
  const roomTypes = React.useMemo(() => adapter.getRoomTypes(), [adapter]);
  const items = React.useMemo(() => adapter.getItems(filter), [adapter, filter]);

  if (loading) {
    return (
      <div className="space-y-2 p-1" aria-busy="true" aria-label={`Loading ${adapter.label}`}>
        <Skeleton className="h-8 w-full rounded-lg" />
        <Skeleton className="h-10 w-full rounded-lg" />
        <Skeleton className="h-10 w-full rounded-lg" />
        <Skeleton className="h-10 w-full rounded-lg" />
      </div>
    );
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2">
      {/* Fixed Search & Filters */}
      <div className="shrink-0 space-y-1.5">
        <div className="relative">
          <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-zinc-500" />
          <input
            type="text"
            aria-label={`Search ${adapter.label}`}
            value={filter.search}
            onChange={(e) => setFilter((f) => ({ ...f, search: e.target.value }))}
            placeholder={`Search ${adapter.label.toLowerCase()}...`}
            className="h-8 w-full rounded-lg border border-white/15 bg-zinc-950 pl-8 pr-2.5 text-xs text-zinc-100 placeholder:text-zinc-500 focus:border-white/35 focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {departments.length > 0 ? (
            <div className="min-w-[110px] flex-1">
              <Combobox
                aria-label="Filter by department"
                value={filter.department}
                allowClear
                clearLabel="All departments"
                placeholder="All departments"
                searchPlaceholder="Department..."
                options={departments.map((d) => ({ value: d, label: d }))}
                onChange={(val) => setFilter((f) => ({ ...f, department: val }))}
              />
            </div>
          ) : null}

          {adapter.showRoomTypeFilter && roomTypes.length > 0 ? (
            <div className="min-w-[110px] flex-1">
              <Combobox
                aria-label="Filter by room type"
                value={filter.roomType}
                allowClear
                clearLabel="All room types"
                placeholder="All room types"
                searchPlaceholder="Room type..."
                options={roomTypes.map((rt) => ({ value: rt, label: formatRoomType(rt) }))}
                onChange={(val) => setFilter((f) => ({ ...f, roomType: val }))}
              />
            </div>
          ) : null}

          <div className="ml-auto flex items-center gap-1">
            {adapter.hasOverrides?.() && adapter.resetToInherited ? (
              <button
                type="button"
                onClick={() => adapter.resetToInherited?.()}
                className="rounded border border-amber-400/30 px-2 py-1 text-[10px] text-amber-300 hover:bg-amber-500/10"
              >
                Reset to inherited
              </button>
            ) : null}
            <button
              type="button"
              disabled={items.length === 0}
              onClick={() => adapter.selectAllVisible(items.map((i) => i.id))}
              className="rounded border border-white/15 px-2 py-1 text-[10px] text-zinc-300 hover:border-white/30 hover:text-white disabled:opacity-40"
            >
              Select all
            </button>
            <button
              type="button"
              disabled={adapter.getSelectedCount() === 0}
              onClick={() => adapter.clearAll()}
              className="rounded border border-white/15 px-2 py-1 text-[10px] text-zinc-400 hover:border-white/30 hover:text-white disabled:opacity-40"
            >
              Clear
            </button>
          </div>
        </div>
      </div>

      {/* Scrollable Compact Checkbox List */}
      <div className="min-h-0 flex-1 space-y-1 overflow-y-auto pr-0.5">
        {items.length === 0 ? (
          <div className="rounded-lg border border-dashed border-white/10 p-4 text-center text-[11px] text-zinc-500">
            No matching {adapter.label.toLowerCase()} found.
          </div>
        ) : (
          items.map((item) => (
            <label
              key={item.id}
              className={`flex cursor-pointer items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 transition ${
                item.selected
                  ? 'border-white/25 bg-white/[0.04]'
                  : 'border-white/10 bg-zinc-950/60 hover:border-white/20'
              }`}
            >
              <div className="flex min-w-0 items-center gap-2">
                <input
                  type="checkbox"
                  checked={item.selected}
                  disabled={item.inherited}
                  onChange={(e) => adapter.toggleItem(item.id, e.target.checked)}
                  className="h-3.5 w-3.5 shrink-0 accent-zinc-100 disabled:cursor-not-allowed"
                />
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="truncate text-xs font-medium text-zinc-100">
                      {item.title}
                    </span>
                    {item.inheritanceStatus ? (
                      <span
                        className={`shrink-0 rounded border px-1 py-0.2 font-mono text-[9px] uppercase ${
                          item.inheritanceStatus === 'OVERRIDDEN'
                            ? 'border-amber-400/35 text-amber-300'
                            : item.inheritanceStatus === 'DISABLED'
                              ? 'border-red-400/35 text-red-300'
                              : item.inheritanceStatus === 'LOCAL'
                                ? 'border-sky-400/35 text-sky-300'
                                : 'border-white/15 text-zinc-400'
                        }`}
                      >
                        {item.inheritanceStatus === 'INHERITED'
                          ? 'Inherited'
                          : item.inheritanceStatus}
                      </span>
                    ) : item.inherited ? (
                      <span className="shrink-0 rounded border border-white/15 px-1 py-0.2 font-mono text-[9px] uppercase text-zinc-400">
                        Inherited
                      </span>
                    ) : null}
                  </div>
                  <div className="truncate text-[10px] text-zinc-400">{item.subtitle}</div>
                </div>
              </div>
              {item.meta ? (
                <span
                  className={`shrink-0 font-mono text-[10px] ${
                    item.statusTone === 'error'
                      ? 'text-red-400'
                      : item.statusTone === 'warn'
                        ? 'text-amber-400'
                        : item.statusTone === 'ok'
                          ? 'text-emerald-400'
                          : 'text-zinc-400'
                  }`}
                >
                  {item.meta}
                </span>
              ) : null}
            </label>
          ))
        )}
      </div>
    </div>
  );
}
