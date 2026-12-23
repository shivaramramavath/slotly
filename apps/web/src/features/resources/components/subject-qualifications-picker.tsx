'use client';

import * as React from 'react';
import Link from 'next/link';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { QualifiedSubjectSummary, SubjectType } from '@slotly/contracts';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { inputClassName } from '@/components/ui/form-field';
import {
  fetchSubjectsForPicker,
  resourcesQueryKeys,
} from '../api/resources.api';
import { CreateSubjectDialog } from './create-subject-dialog';

interface SubjectQualificationsPickerProps {
  selectedIds: string[];
  onChange: (nextIds: string[]) => void;
  selectedSubjectsCache?: QualifiedSubjectSummary[];
  department?: string;
  departments: Array<{ id: string; name: string }>;
}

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
  const [createOpen, setCreateOpen] = React.useState(false);
  const [bulkConfirmOpen, setBulkConfirmOpen] = React.useState(false);

  // Maintain local map of known subject summaries so selected chips always show rich metadata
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
      { search, filterDept, filterProgram, filterSemester, filterType },
    ],
    queryFn: () =>
      fetchSubjectsForPicker({
        search: search || undefined,
        department: filterDept || undefined,
        programScope: filterProgram || undefined,
        semester: filterSemester || undefined,
        type: filterType || undefined,
        page: 1,
        limit: 50,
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

  function handleSelectAllInScope() {
    const next = new Set(selectedIds);
    for (const item of availableItems) {
      next.add(item.id);
    }
    onChange(Array.from(next));
    setBulkConfirmOpen(false);
  }

  const isLibraryEmpty =
    !pickerQuery.isLoading &&
    availableItems.length === 0 &&
    !search &&
    !filterDept &&
    !filterProgram &&
    !filterSemester &&
    !filterType;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-muted-foreground">
          Qualified means this person can teach the subject. Assigning them to sections happens in
          the Blueprint.
        </p>
        <div className="flex items-center gap-3">
          <span className="font-mono text-xs text-foreground">
            {selectedIds.length} {selectedIds.length === 1 ? 'subject' : 'subjects'} selected
          </span>
          <Link
            href="/resources?kind=subject"
            className="text-xs text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
          >
            Open Subject library
          </Link>
        </div>
      </div>

      {selectedIds.length === 0 && (
        <div className="rounded-md border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-300">
          Cannot be auto-assigned until subjects are added.
        </div>
      )}

      {/* Selected chips */}
      {groupedSelected.length > 0 && (
        <div className="flex flex-wrap gap-2 rounded-md border border-border bg-muted/20 p-3">
          {groupedSelected.map((sub) => (
            <span
              key={sub.id}
              className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs ${
                sub.archived
                  ? 'border-amber-500/40 bg-amber-500/10 text-amber-300'
                  : 'border-border bg-card text-foreground'
              }`}
            >
              <span className="font-mono text-[11px] text-muted-foreground">{sub.code}</span>
              <span className="font-medium">{sub.name}</span>
              <span className="text-[11px] text-muted-foreground">
                ({sub.department} · {sub.semester})
              </span>
              {sub.archived && (
                <span className="rounded bg-amber-500/20 px-1 text-[10px] uppercase">
                  Archived
                </span>
              )}
              <button
                type="button"
                onClick={() => removeSubject(sub.id)}
                aria-label={`Remove ${sub.code} ${sub.name}`}
                className="ml-1 rounded px-1 text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                ×
              </button>
            </span>
          ))}
        </div>
      )}

      {/* Suggestions row for selected department */}
      {department && suggestedItems.length > 0 && (
        <div className="space-y-2 rounded-md border border-border/80 bg-muted/10 p-3">
          <p className="font-mono text-[11px] uppercase tracking-wider text-muted-foreground">
            Suggested for {department} (needs eligible faculty)
          </p>
          <div className="flex flex-wrap gap-2">
            {suggestedItems.map((sub) => (
              <button
                key={sub.id}
                type="button"
                onClick={() => addSubject(sub.id)}
                className="inline-flex items-center gap-1.5 rounded-md border border-border bg-card px-2.5 py-1 text-xs text-foreground transition-colors hover:border-foreground/40"
              >
                <span className="text-emerald-400">+</span>
                <span className="font-mono text-[11px]">{sub.code}</span>
                <span>{sub.name}</span>
                <span className="text-[10px] text-amber-300">
                  ({sub.eligibleFacultyCount ?? 0} eligible)
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      {isLibraryEmpty ? (
        <div className="rounded-md border border-dashed border-border p-6 text-center">
          <p className="text-sm font-medium text-foreground">No subjects in the library yet</p>
          <p className="mt-1 text-xs text-muted-foreground">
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
        <div className="space-y-3 rounded-md border border-border p-3">
          <div className="grid gap-2 sm:grid-cols-6">
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search code or subject name..."
              aria-label="Search subjects"
              className={`${inputClassName} sm:col-span-2`}
            />
            <select
              aria-label="Filter subjects by department"
              value={filterDept}
              onChange={(e) => setFilterDept(e.target.value)}
              className={inputClassName}
            >
              <option value="">All departments</option>
              {departments.map((d) => (
                <option key={d.id} value={d.name}>
                  {d.name}
                </option>
              ))}
            </select>
            <input
              type="text"
              value={filterProgram}
              onChange={(e) => setFilterProgram(e.target.value)}
              placeholder="Program..."
              aria-label="Filter by program"
              className={inputClassName}
            />
            <input
              type="text"
              value={filterSemester}
              onChange={(e) => setFilterSemester(e.target.value)}
              placeholder="Semester..."
              aria-label="Filter by semester"
              className={inputClassName}
            />
            <select
              aria-label="Filter subjects by type"
              value={filterType}
              onChange={(e) => setFilterType(e.target.value as SubjectType | '')}
              className={inputClassName}
            >
              <option value="">All types</option>
              <option value="theory">Theory</option>
              <option value="laboratory">Laboratory</option>
              <option value="tutorial">Tutorial</option>
              <option value="seminar">Seminar</option>
              <option value="practical">Practical</option>
              <option value="other">Other</option>
            </select>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Button
                type="button"
                size="sm"
                variant="secondary"
                disabled={availableItems.length === 0}
                onClick={() => setBulkConfirmOpen(true)}
              >
                Select all in this scope ({availableItems.length})
              </Button>
              {selectedIds.length > 0 && (
                <Button type="button" size="sm" variant="ghost" onClick={() => onChange([])}>
                  Clear selected
                </Button>
              )}
            </div>
            <Button type="button" size="sm" variant="secondary" onClick={() => setCreateOpen(true)}>
              + Create subject
            </Button>
          </div>

          <div className="max-h-64 divide-y divide-border/60 overflow-y-auto rounded-md border border-border">
            {pickerQuery.isLoading ? (
              <div className="p-4 text-xs text-muted-foreground">Loading subjects...</div>
            ) : availableItems.length === 0 ? (
              <div className="p-4 text-xs text-muted-foreground">
                No active subjects match the current filters.
              </div>
            ) : (
              availableItems.map((sub) => {
                const checked = selectedSet.has(sub.id);
                return (
                  <label
                    key={sub.id}
                    className="flex cursor-pointer items-center justify-between gap-3 px-3 py-2 text-xs hover:bg-muted/30"
                  >
                    <div className="flex items-center gap-2.5">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleSubject(sub.id)}
                        className="h-4 w-4 rounded border-border accent-amber-400"
                      />
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-[11px] text-muted-foreground">
                            {sub.code}
                          </span>
                          <span className="font-medium text-foreground">{sub.name}</span>
                          {(sub.eligibleFacultyCount ?? 0) === 0 && (
                            <span className="rounded border border-amber-500/40 bg-amber-500/10 px-1.5 py-0.5 text-[10px] text-amber-300">
                              No eligible faculty
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-muted-foreground">
                          {sub.department} · {sub.programScope} · {sub.semester} · {sub.type} ·{' '}
                          {sub.periodsPerWeek} periods/wk
                        </p>
                      </div>
                    </div>
                  </label>
                );
              })
            )}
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
        title="Select all subjects in scope?"
        description={`This will add ${availableItems.length} visible subject(s) to this faculty member's qualified subjects.`}
        confirmLabel="Select all"
        onConfirm={handleSelectAllInScope}
        onCancel={() => setBulkConfirmOpen(false)}
      />
    </div>
  );
}
