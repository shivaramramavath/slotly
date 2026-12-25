'use client';

import * as React from 'react';
import Link from 'next/link';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ExternalLink, Plus, Search, X } from 'lucide-react';
import type { QualifiedSubjectSummary, SubjectType } from '@slotly/contracts';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { ApiClientError } from '@/shared/api/api-client';
import { Combobox } from '@/shared/ui/combobox';
import { StatusBanner } from '@/shared/ui/form-section';
import { Skeleton } from '@/shared/ui/skeleton';
import { fetchSubjectsForPicker, resourcesQueryKeys } from '../api/resources.api';
import { CreateSubjectDialog } from './create-subject-dialog';

interface SubjectQualificationsPickerProps {
  selectedIds: string[];
  onChange: (nextIds: string[]) => void;
  selectedSubjectsCache?: QualifiedSubjectSummary[];
  department?: string;
  departments: Array<{ id: string; name: string }>;
}

const TYPE_OPTIONS: Array<{ value: SubjectType; label: string }> = [
  { value: 'theory', label: 'Theory' },
  { value: 'laboratory', label: 'Laboratory' },
  { value: 'tutorial', label: 'Tutorial' },
  { value: 'seminar', label: 'Seminar' },
  { value: 'practical', label: 'Practical' },
  { value: 'other', label: 'Other' },
];

export function SubjectQualificationsPicker({
  selectedIds,
  onChange,
  selectedSubjectsCache = [],
  department,
  departments,
}: SubjectQualificationsPickerProps) {
  const queryClient = useQueryClient();
  const [search, setSearch] = React.useState('');
  const [filterDept, setFilterDept] = React.useState('');
  const [filterProgram, setFilterProgram] = React.useState('');
  const [filterSemester, setFilterSemester] = React.useState('');
  const [filterType, setFilterType] = React.useState<SubjectType | ''>('');
  const [page, setPage] = React.useState(1);
  const [createOpen, setCreateOpen] = React.useState(false);
  const [bulkConfirmOpen, setBulkConfirmOpen] = React.useState(false);
  const [showAllChips, setShowAllChips] = React.useState(false);
  const [focusedIdx, setFocusedIdx] = React.useState(-1);

  const [knownById, setKnownById] = React.useState<Map<string, QualifiedSubjectSummary>>(() => {
    const m = new Map<string, QualifiedSubjectSummary>();
    for (const s of selectedSubjectsCache) m.set(s.id, s);
    return m;
  });

  React.useEffect(() => {
    if (selectedSubjectsCache.length === 0) return;
    setKnownById((prev) => {
      const next = new Map(prev);
      for (const s of selectedSubjectsCache) next.set(s.id, s);
      return next;
    });
  }, [selectedSubjectsCache]);

  const pickerQuery = useQuery({
    queryKey: [
      'resources',
      'subjects-picker',
      { search, filterDept, filterProgram, filterSemester, filterType, page },
    ],
    queryFn: () =>
      fetchSubjectsForPicker({
        search: search || undefined,
        department: filterDept || undefined,
        programScope: filterProgram || undefined,
        semester: filterSemester || undefined,
        type: filterType || undefined,
        page,
        limit: 25,
      }),
  });

  const deptSuggestionsQuery = useQuery({
    queryKey: ['resources', 'subjects-picker', 'suggestions', department],
    enabled: Boolean(department),
    queryFn: () =>
      fetchSubjectsForPicker({
        department: department || undefined,
        page: 1,
        limit: 25,
      }),
  });

  React.useEffect(() => {
    const items = [...(pickerQuery.data?.items ?? []), ...(deptSuggestionsQuery.data?.items ?? [])];
    if (items.length === 0) return;
    setKnownById((prev) => {
      const next = new Map(prev);
      for (const s of items) next.set(s.id, s);
      return next;
    });
  }, [pickerQuery.data?.items, deptSuggestionsQuery.data?.items]);

  const selectedSet = React.useMemo(() => new Set(selectedIds), [selectedIds]);
  const availableItems = pickerQuery.data?.items ?? [];
  const totalItems = pickerQuery.data?.total ?? 0;

  const suggestedItems = React.useMemo(() => {
    if (!department) return [];
    return (deptSuggestionsQuery.data?.items ?? [])
      .filter((s) => !selectedSet.has(s.id) && (s.eligibleFacultyCount ?? 0) <= 1)
      .sort((a, b) => (a.eligibleFacultyCount ?? 0) - (b.eligibleFacultyCount ?? 0))
      .slice(0, 6);
  }, [department, deptSuggestionsQuery.data?.items, selectedSet]);

  const groupedSelected = React.useMemo(() => {
    const resolved = selectedIds
      .map((id) => knownById.get(id))
      .filter((s): s is QualifiedSubjectSummary => Boolean(s));
    return resolved.sort((a, b) => {
      const deptCmp = a.department.localeCompare(b.department);
      if (deptCmp !== 0) return deptCmp;
      const scopeCmp = a.semester.localeCompare(b.semester);
      if (scopeCmp !== 0) return scopeCmp;
      return a.code.localeCompare(b.code);
    });
  }, [selectedIds, knownById]);

  const visibleChips = showAllChips ? groupedSelected : groupedSelected.slice(0, 6);
  const hiddenChipsCount = Math.max(0, groupedSelected.length - visibleChips.length);

  function addSubject(id: string) {
    if (selectedSet.has(id)) return;
    onChange([...selectedIds, id]);
  }

  function removeSubject(id: string) {
    onChange(selectedIds.filter((x) => x !== id));
  }

  function toggleSubject(id: string) {
    if (selectedSet.has(id)) removeSubject(id);
    else addSubject(id);
  }

  function clearFilters() {
    setSearch('');
    setFilterDept('');
    setFilterProgram('');
    setFilterSemester('');
    setFilterType('');
    setPage(1);
  }

  function handleSelectAllInScope() {
    const next = new Set(selectedIds);
    for (const item of availableItems) {
      next.add(item.id);
    }
    onChange(Array.from(next));
    setBulkConfirmOpen(false);
  }

  function handleListKeyDown(e: React.KeyboardEvent<HTMLDivElement>) {
    if (availableItems.length === 0) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setFocusedIdx((i) => Math.min(availableItems.length - 1, i + 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setFocusedIdx((i) => Math.max(0, i - 1));
    } else if (e.key === ' ' && focusedIdx >= 0 && availableItems[focusedIdx]) {
      e.preventDefault();
      toggleSubject(availableItems[focusedIdx]!.id);
    } else if (e.key === 'Escape') {
      setSearch('');
      setFocusedIdx(-1);
    }
  }

  const hasFilters = Boolean(search || filterDept || filterProgram || filterSemester || filterType);
  const isLibraryEmpty = !pickerQuery.isLoading && !pickerQuery.isError && availableItems.length === 0 && !hasFilters;
  const deptOptions = departments.map((d) => ({ value: d.name, label: d.name }));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-0.5">
          <p className="text-xs text-zinc-400">
            Qualified means this person can teach the subject. Assigning them to sections happens in
            the Blueprint.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span className="rounded-full border border-white/15 bg-zinc-900 px-2.5 py-0.5 font-mono text-xs text-zinc-200">
            {selectedIds.length} {selectedIds.length === 1 ? 'subject' : 'subjects'}
          </span>
          <Link href="/resources?kind=subject">
            <Button type="button" size="sm" variant="secondary">
              Open Subject library
              <ExternalLink className="ml-1.5 h-3.5 w-3.5" />
            </Button>
          </Link>
        </div>
      </div>

      {selectedIds.length === 0 ? (
        <StatusBanner
          tone="warning"
          message="Cannot be auto-assigned until at least one qualified subject is added."
        />
      ) : null}

      {/* Selected chips tray */}
      {groupedSelected.length > 0 ? (
        <div className="space-y-2 rounded-lg border border-white/12 bg-zinc-900/50 p-3">
          <div className="flex flex-wrap gap-2">
            {visibleChips.map((sub) => (
              <span
                key={sub.id}
                className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs ${
                  sub.archived
                    ? 'border-amber-500/40 bg-amber-500/10 text-amber-200'
                    : 'border-white/15 bg-zinc-950 text-zinc-100'
                }`}
              >
                <span className="font-mono text-[11px] text-zinc-400">{sub.code}</span>
                <span className="font-medium">{sub.name}</span>
                <span className="text-[11px] text-zinc-400">
                  ({sub.department} · {sub.semester})
                </span>
                {sub.archived ? (
                  <span className="rounded bg-amber-500/20 px-1 text-[10px] uppercase">
                    Archived
                  </span>
                ) : null}
                <button
                  type="button"
                  onClick={() => removeSubject(sub.id)}
                  aria-label={`Remove ${sub.code} ${sub.name}`}
                  className="ml-0.5 rounded p-0.5 text-zinc-400 hover:bg-white/10 hover:text-zinc-100"
                >
                  <X className="h-3 w-3" />
                </button>
              </span>
            ))}
          </div>
          {hiddenChipsCount > 0 || (showAllChips && groupedSelected.length > 6) ? (
            <button
              type="button"
              onClick={() => setShowAllChips((v) => !v)}
              className="text-xs font-medium text-zinc-300 underline-offset-4 hover:text-zinc-100 hover:underline"
            >
              {showAllChips ? 'Show fewer' : `Show all (${groupedSelected.length})`}
            </button>
          ) : null}
        </div>
      ) : null}

      {/* Suggested subjects row */}
      {department && suggestedItems.length > 0 ? (
        <div className="space-y-2 rounded-lg border border-white/10 bg-zinc-900/30 p-3">
          <p className="font-mono text-[11px] uppercase tracking-wider text-zinc-400">
            Suggested for {department}
          </p>
          <div className="flex flex-wrap gap-2">
            {suggestedItems.map((sub) => (
              <button
                key={sub.id}
                type="button"
                onClick={() => addSubject(sub.id)}
                className="inline-flex items-center gap-1.5 rounded-md border border-white/15 bg-zinc-950 px-2.5 py-1 text-xs text-zinc-200 transition-colors hover:border-white/35 hover:text-zinc-100"
              >
                <Plus className="h-3 w-3 text-emerald-400" />
                <span className="font-mono text-[11px] text-zinc-400">{sub.code}</span>
                <span>{sub.name}</span>
                <span className="text-[10px] text-amber-300">
                  {(sub.eligibleFacultyCount ?? 0) === 0
                    ? 'No eligible faculty yet'
                    : `${sub.eligibleFacultyCount} eligible`}
                </span>
              </button>
            ))}
          </div>
        </div>
      ) : null}

      {pickerQuery.isError ? (
        <StatusBanner
          tone="error"
          message={
            pickerQuery.error instanceof ApiClientError
              ? pickerQuery.error.message
              : 'Failed to load subjects from library.'
          }
          requestId={
            pickerQuery.error instanceof ApiClientError ? pickerQuery.error.requestId : undefined
          }
          onRetry={() => void pickerQuery.refetch()}
        />
      ) : isLibraryEmpty ? (
        <div className="rounded-lg border border-dashed border-white/15 p-6 text-center">
          <p className="text-sm font-medium text-zinc-100">No subjects in the library yet</p>
          <p className="mt-1 text-xs text-zinc-400">
            Add subjects first or import them via CSV to link faculty qualifications.
          </p>
          <div className="mt-4 flex justify-center gap-2">
            <Button type="button" size="sm" variant="primary" onClick={() => setCreateOpen(true)}>
              Add subject
            </Button>
            <Link href="/resources/import">
              <Button type="button" size="sm" variant="secondary">
                Import subjects
              </Button>
            </Link>
          </div>
        </div>
      ) : (
        <div className="space-y-3 rounded-lg border border-white/12 bg-zinc-950/60 p-3">
          {/* Toolbar */}
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-12">
            <div className="relative sm:col-span-4">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-500" />
              <input
                type="search"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="Search code or name..."
                aria-label="Search subjects"
                className="h-10 w-full rounded-lg border border-white/15 bg-zinc-950/90 pl-9 pr-3 text-xs text-zinc-100 placeholder:text-zinc-500 focus:border-white/40 focus:outline-none focus:ring-2 focus:ring-white/15"
              />
            </div>

            <div className="sm:col-span-3">
              <Combobox
                value={filterDept}
                onChange={(v) => {
                  setFilterDept(v);
                  setPage(1);
                }}
                options={deptOptions}
                placeholder="All departments"
                allowClear
                aria-label="Filter subjects by department"
              />
            </div>

            <div className="sm:col-span-2">
              <input
                type="text"
                value={filterProgram}
                onChange={(e) => {
                  setFilterProgram(e.target.value);
                  setPage(1);
                }}
                placeholder="Program..."
                aria-label="Filter by program"
                className="h-10 w-full rounded-lg border border-white/15 bg-zinc-950/90 px-3 text-xs text-zinc-100 placeholder:text-zinc-500 focus:border-white/40 focus:outline-none focus:ring-2 focus:ring-white/15"
              />
            </div>

            <div className="sm:col-span-3">
              <Combobox
                value={filterType}
                onChange={(v) => {
                  setFilterType(v as SubjectType | '');
                  setPage(1);
                }}
                options={TYPE_OPTIONS}
                placeholder="All types"
                allowClear
                aria-label="Filter subjects by type"
              />
            </div>
          </div>

          {hasFilters ? (
            <div className="flex flex-wrap items-center gap-2 text-xs">
              {filterDept ? (
                <span className="inline-flex items-center gap-1 rounded border border-white/15 bg-zinc-900 px-2 py-0.5 text-zinc-300">
                  Dept: {filterDept}
                  <button type="button" onClick={() => setFilterDept('')} aria-label="Clear department filter">
                    <X className="h-3 w-3" />
                  </button>
                </span>
              ) : null}
              {filterProgram ? (
                <span className="inline-flex items-center gap-1 rounded border border-white/15 bg-zinc-900 px-2 py-0.5 text-zinc-300">
                  Program: {filterProgram}
                  <button type="button" onClick={() => setFilterProgram('')} aria-label="Clear program filter">
                    <X className="h-3 w-3" />
                  </button>
                </span>
              ) : null}
              {filterType ? (
                <span className="inline-flex items-center gap-1 rounded border border-white/15 bg-zinc-900 px-2 py-0.5 text-zinc-300">
                  Type: {filterType}
                  <button type="button" onClick={() => setFilterType('')} aria-label="Clear type filter">
                    <X className="h-3 w-3" />
                  </button>
                </span>
              ) : null}
              <button
                type="button"
                onClick={clearFilters}
                className="text-zinc-400 underline-offset-4 hover:text-zinc-100 hover:underline"
              >
                Clear filters
              </button>
            </div>
          ) : null}

          {/* Scrollable subject rows */}
          <div
            role="listbox"
            aria-label="Available subjects"
            aria-multiselectable="true"
            tabIndex={0}
            onKeyDown={handleListKeyDown}
            className="max-h-72 divide-y divide-white/10 overflow-y-auto rounded-lg border border-white/10 focus:outline-none focus:ring-2 focus:ring-white/20"
          >
            {pickerQuery.isLoading ? (
              <div className="space-y-2 p-3">
                {Array.from({ length: 4 }).map((_, i) => (
                  <Skeleton key={i} className="h-11 w-full rounded-md" />
                ))}
              </div>
            ) : availableItems.length === 0 ? (
              <div className="p-6 text-center text-xs text-zinc-400">
                <p>No active subjects match these filters.</p>
                <button
                  type="button"
                  onClick={clearFilters}
                  className="mt-2 font-medium text-zinc-200 underline underline-offset-4"
                >
                  Clear filters
                </button>
              </div>
            ) : (
              availableItems.map((sub, idx) => {
                const checked = selectedSet.has(sub.id);
                const focused = focusedIdx === idx;
                return (
                  <label
                    key={sub.id}
                    className={`flex cursor-pointer items-center justify-between gap-3 px-3 py-2.5 text-xs transition-colors ${
                      focused ? 'bg-white/10' : 'hover:bg-white/5'
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleSubject(sub.id)}
                        className="h-4 w-4 shrink-0 rounded border-white/25 bg-zinc-900 text-zinc-100 accent-zinc-200"
                      />
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-[11px] text-zinc-400">{sub.code}</span>
                          <span className="truncate font-medium text-zinc-100">{sub.name}</span>
                          <span className="rounded border border-white/10 bg-zinc-900 px-1.5 py-0.5 text-[10px] uppercase text-zinc-300">
                            {sub.type}
                          </span>
                          {(sub.eligibleFacultyCount ?? 0) === 0 ? (
                            <span className="rounded border border-amber-500/40 bg-amber-500/10 px-1.5 py-0.5 text-[10px] text-amber-300">
                              0 eligible faculty
                            </span>
                          ) : (
                            <span className="text-[11px] text-zinc-400">
                              {sub.eligibleFacultyCount} eligible faculty
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5 text-[11px] text-zinc-400">
                          {sub.department} · {sub.programScope} · {sub.semester} ·{' '}
                          {sub.periodsPerWeek} periods/wk
                        </p>
                      </div>
                    </div>
                  </label>
                );
              })
            )}
          </div>

          {/* Footer toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs">
            <div className="flex items-center gap-2">
              <Button
                type="button"
                size="sm"
                variant="secondary"
                disabled={availableItems.length === 0}
                onClick={() => setBulkConfirmOpen(true)}
              >
                Select all in results ({availableItems.length})
              </Button>
              {selectedIds.length > 0 ? (
                <Button type="button" size="sm" variant="ghost" onClick={() => onChange([])}>
                  Clear selected
                </Button>
              ) : null}
              <span className="text-zinc-400">
                Showing {availableItems.length} of {totalItems}
              </span>
            </div>

            <div className="flex items-center gap-2">
              {totalItems > 25 ? (
                <>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    disabled={page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                  >
                    Prev
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    disabled={page * 25 >= totalItems}
                    onClick={() => setPage((p) => p + 1)}
                  >
                    Next
                  </Button>
                </>
              ) : null}
              <Button type="button" size="sm" variant="secondary" onClick={() => setCreateOpen(true)}>
                <Plus className="mr-1 h-3.5 w-3.5" />
                Create subject
              </Button>
            </div>
          </div>
        </div>
      )}

      <CreateSubjectDialog
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        defaultDepartment={department || filterDept}
        departments={departments}
        onCreated={(created) => {
          setKnownById((prev) => new Map(prev).set(created.id, created));
          addSubject(created.id);
          void queryClient.invalidateQueries({ queryKey: resourcesQueryKeys.all });
          void pickerQuery.refetch();
        }}
      />

      <ConfirmDialog
        open={bulkConfirmOpen}
        title="Select all subjects in results?"
        description={`This will add ${availableItems.length} visible subject(s) to this faculty member's qualified subjects.`}
        confirmLabel="Select all"
        onConfirm={handleSelectAllInScope}
        onCancel={() => setBulkConfirmOpen(false)}
      />
    </div>
  );
}
