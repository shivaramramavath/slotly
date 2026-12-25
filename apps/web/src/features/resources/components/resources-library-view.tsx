'use client';

import * as React from 'react';
import Link from 'next/link';
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ResourceKind } from '@slotly/contracts';
import type { ColumnDef } from '@tanstack/react-table';
import { useDebounce } from 'use-debounce';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { EmptyState } from '@/components/ui/empty-state';
import { PageHeader } from '@/components/ui/page-header';
import { ProgressBar } from '@/components/ui/progress-bar';
import { StatusChip } from '@/components/ui/status-chip';
import { TopNav } from '@/components/ui/top-nav';
import { ApiClientError } from '@/shared/api/api-client';
import { DataBoundary } from '@/shared/data-states/DataBoundary';
import { Combobox } from '@/shared/ui/combobox';
import { notifyError, notifySuccess, notifyWarning } from '@/shared/ui/sonner-toast';
import { TableSkeleton } from '@/shared/ui/skeletons';
import { TanStackDataTable } from '@/shared/ui/tanstack-table';
import {
  archiveResource,
  duplicateSubject,
  exportResourcesCsv,
  fetchResourceCounts,
  fetchResourcesPaged,
  resourcesQueryKeys,
  restoreResource,
  type ResourceRowDto,
} from '../api/resources.api';

export function ResourcesLibraryView() {
  const queryClient = useQueryClient();

  const [kind, setKind] = React.useState<ResourceKind>('faculty');
  const [searchInput, setSearchInput] = React.useState('');
  const [debouncedSearch] = useDebounce(searchInput, 250);
  const [statusFilter, setStatusFilter] = React.useState<'active' | 'archived' | 'all'>('active');
  const [departmentFilter, setDepartmentFilter] = React.useState('');
  const [typeFilter, setTypeFilter] = React.useState('');
  const [page, setPage] = React.useState(1);
  const limit = 20;

  const [selectedIds, setSelectedIds] = React.useState<Set<string>>(new Set());
  const [exportOpen, setExportOpen] = React.useState(false);
  const [exportFormat, setExportFormat] = React.useState<'csv' | 'xlsx'>('csv');
  const [archiveTarget, setArchiveTarget] = React.useState<ResourceRowDto | null>(null);
  const [restoreTarget, setRestoreTarget] = React.useState<ResourceRowDto | null>(null);

  React.useEffect(() => {
    setPage(1);
    setSelectedIds(new Set());
  }, [kind, debouncedSearch, statusFilter, departmentFilter, typeFilter]);

  const countsQuery = useQuery({
    queryKey: resourcesQueryKeys.counts,
    queryFn: fetchResourceCounts,
  });

  const listParams = {
    search: debouncedSearch.trim() || undefined,
    department: departmentFilter.trim() || undefined,
    type: typeFilter.trim() || undefined,
    status: statusFilter,
    page,
    limit,
  };

  const listQuery = useQuery({
    queryKey: resourcesQueryKeys.list(kind, listParams),
    queryFn: () => fetchResourcesPaged(kind, listParams),
    placeholderData: keepPreviousData,
  });

  const items = listQuery.data?.items ?? [];
  const total = listQuery.data?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / limit));
  const counts = countsQuery.data ?? { faculty: 0, subjects: 0, rooms: 0 };

  function refreshResources() {
    void queryClient.invalidateQueries({ queryKey: resourcesQueryKeys.all });
  }

  async function handleArchiveSingle() {
    if (!archiveTarget) return;
    try {
      await archiveResource(archiveTarget.kind, archiveTarget._id);
      setArchiveTarget(null);
      notifyWarning('Resource archived (existing drafts flagged, published unchanged)');
      refreshResources();
    } catch (err) {
      notifyError(
        err instanceof ApiClientError ? err.message : 'Unable to archive resource',
        err instanceof ApiClientError ? err.requestId : undefined,
      );
    }
  }

  async function handleRestoreSingle() {
    if (!restoreTarget) return;
    try {
      await restoreResource(restoreTarget.kind, restoreTarget._id);
      setRestoreTarget(null);
      notifySuccess('Resource restored to active library');
      refreshResources();
    } catch (err) {
      notifyError(
        err instanceof ApiClientError ? err.message : 'Unable to restore resource',
        err instanceof ApiClientError ? err.requestId : undefined,
      );
    }
  }

  async function handleBulkArchive() {
    if (selectedIds.size === 0) return;
    try {
      await Promise.all([...selectedIds].map((id) => archiveResource(kind, id)));
      notifyWarning(`Archived ${selectedIds.size} ${kind} record(s)`);
      setSelectedIds(new Set());
      refreshResources();
    } catch (err) {
      notifyError(
        err instanceof ApiClientError ? err.message : 'Bulk archive failed',
        err instanceof ApiClientError ? err.requestId : undefined,
      );
    }
  }

  async function handleDuplicateSubject(id: string) {
    try {
      const copy = await duplicateSubject(id);
      notifySuccess(`Duplicated as ${copy.code}`);
      refreshResources();
    } catch (err) {
      notifyError(
        err instanceof ApiClientError ? err.message : 'Unable to duplicate subject',
        err instanceof ApiClientError ? err.requestId : undefined,
      );
    }
  }

  async function handleExport() {
    try {
      const csv = await exportResourcesCsv({
        kind,
        department: departmentFilter.trim() || undefined,
        status: statusFilter,
        format: exportFormat,
      });
      setExportOpen(false);
      if (typeof csv === 'string' && csv.length > 0) {
        const ext = exportFormat === 'xlsx' ? 'csv' : 'csv';
        const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `slotly-${kind}.${ext}`;
        a.click();
        URL.revokeObjectURL(url);
        notifySuccess(`Exported ${total} ${kind} record(s)`);
      }
    } catch (err) {
      notifyError(
        err instanceof ApiClientError ? err.message : 'Export failed',
        err instanceof ApiClientError ? err.requestId : undefined,
      );
    }
  }

  const columns: ColumnDef<ResourceRowDto, unknown>[] = [
    {
      id: 'select',
      header: () => (
        <input
          type="checkbox"
          aria-label="Select all visible rows"
          checked={items.length > 0 && items.every((r) => selectedIds.has(r._id))}
          onChange={(e) => {
            if (e.target.checked) {
              setSelectedIds(new Set(items.map((r) => r._id)));
            } else {
              setSelectedIds(new Set());
            }
          }}
          className="h-4 w-4 accent-yellow-400"
        />
      ),
      enableSorting: false,
      cell: ({ row }) => {
        const r = row.original;
        return (
          <input
            type="checkbox"
            aria-label={`Select ${r.name}`}
            checked={selectedIds.has(r._id)}
            onChange={(e) => {
              setSelectedIds((prev) => {
                const next = new Set(prev);
                if (e.target.checked) next.add(r._id);
                else next.delete(r._id);
                return next;
              });
            }}
            className="h-4 w-4 accent-yellow-400"
          />
        );
      },
    },
    {
      accessorKey: 'name',
      header: kind === 'room' ? 'Room' : 'Name',
      cell: ({ row }) => {
        const r = row.original;
        return (
          <Link
            href={`/resources/${r.kind}/${r._id}`}
            className="font-medium text-zinc-100 hover:text-yellow-400"
          >
            {r.name}
            <div className="font-mono text-xs text-zinc-400">
              {r.facultyId ?? r.code ?? `${r.building ?? ''} · ${r.number ?? ''}`}
            </div>
          </Link>
        );
      },
    },
    {
      id: 'deptOrType',
      accessorFn: (r) => (kind === 'room' ? r.type : r.department ?? ''),
      header: kind === 'room' ? 'Type · Capacity' : 'Department',
      cell: ({ row }) => {
        const r = row.original;
        return kind === 'room'
          ? `${r.type ?? 'classroom'} · Cap ${r.capacity ?? 0}`
          : (r.department ?? '—');
      },
    },
    {
      id: 'load',
      enableSorting: false,
      header: kind === 'faculty' ? 'Workload' : kind === 'subject' ? 'Periods/wk' : 'Fixed Room',
      cell: ({ row }) => {
        const r = row.original;
        if (kind === 'faculty') {
          return (
            <div className="w-36 space-y-1">
              <div className="font-mono text-xs text-zinc-300">
                0 / {r.workload?.maxPeriods ?? 20}
              </div>
              <ProgressBar value={0} />
            </div>
          );
        }
        if (kind === 'subject') {
          return (
            <span className="font-mono text-xs">
              {r.periodsPerWeek ?? 0} ({r.sessionsPerWeek ?? 0}×{r.consecutivePeriods ?? 1})
            </span>
          );
        }
        return (
          <span className="text-xs text-zinc-300">
            {r.fixedForSectionId ? 'Fixed classroom' : 'Shared pool'}
          </span>
        );
      },
    },
    {
      id: 'status',
      enableSorting: false,
      header: 'Status',
      cell: ({ row }) => {
        const r = row.original;
        return (
          <StatusChip
            tone={r.archivedAt ? 'neutral' : 'success'}
            icon={r.archivedAt ? 'hollow' : 'check'}
            label={r.archivedAt ? 'Archived' : 'Active'}
          />
        );
      },
    },
    {
      id: 'actions',
      enableSorting: false,
      header: '',
      cell: ({ row }) => {
        const r = row.original;
        return (
          <div className="flex flex-wrap justify-end gap-1.5">
            <Link href={`/resources/${r.kind}/${r._id}`}>
              <Button size="sm" variant="secondary">
                Details
              </Button>
            </Link>
            {r.kind === 'subject' && !r.archivedAt ? (
              <Button
                size="sm"
                variant="ghost"
                onClick={() => void handleDuplicateSubject(r._id)}
              >
                Duplicate
              </Button>
            ) : null}
            {r.archivedAt ? (
              <Button size="sm" variant="secondary" onClick={() => setRestoreTarget(r)}>
                Restore
              </Button>
            ) : (
              <Button size="sm" variant="ghost" onClick={() => setArchiveTarget(r)}>
                Archive
              </Button>
            )}
          </div>
        );
      },
    },
  ];

  const errObj = listQuery.error as ApiClientError | undefined;

  return (
    <div className="min-h-screen pb-16">
      <TopNav role="DESIGNER" />
      <main className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6">
        <PageHeader
          eyebrow="SETUP / RESOURCE LIBRARY"
          title="Resource library"
          description="Manage faculty, subjects, and rooms & labs. Archived items remain in existing drafts with a review flag."
          actions={
            <div className="flex flex-wrap gap-2">
              <Link href="/resources/availability">
                <Button variant="secondary">Availability</Button>
              </Link>
              <Link href="/resources/changes">
                <Button variant="secondary">Resource changes</Button>
              </Link>
              <Link href="/resources/import">
                <Button variant="secondary">Import CSV</Button>
              </Link>
              <Button variant="secondary" onClick={() => setExportOpen(true)}>
                Export
              </Button>
              <Link href={`/resources/new?kind=${kind}`}>
                <Button variant="primary">+ Add {kind}</Button>
              </Link>
            </div>
          }
        />

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-2">
            {(
              [
                { id: 'faculty', label: `Faculty · ${counts.faculty}` },
                { id: 'subject', label: `Subjects · ${counts.subjects}` },
                { id: 'room', label: `Rooms & Labs · ${counts.rooms}` },
              ] as const
            ).map((t) => (
              <Button
                key={t.id}
                size="sm"
                variant={kind === t.id ? 'primary' : 'secondary'}
                onClick={() => setKind(t.id)}
              >
                {t.label}
              </Button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder={`Search ${kind}...`}
              aria-label={`Search ${kind}`}
              className="h-9 w-52 rounded-lg border border-white/15 bg-zinc-950 px-3 text-sm text-zinc-100 placeholder:text-zinc-500"
            />
            <input
              value={departmentFilter}
              onChange={(e) => setDepartmentFilter(e.target.value)}
              placeholder="Department..."
              aria-label="Filter by department"
              className="h-9 w-36 rounded-lg border border-white/15 bg-zinc-950 px-3 text-sm text-zinc-100 placeholder:text-zinc-500"
            />
            {kind !== 'faculty' ? (
              <input
                value={typeFilter}
                onChange={(e) => setTypeFilter(e.target.value)}
                placeholder="Type (e.g. theory)"
                aria-label="Filter by type"
                className="h-9 w-36 rounded-lg border border-white/15 bg-zinc-950 px-3 text-sm text-zinc-100 placeholder:text-zinc-500"
              />
            ) : null}
            <Combobox
              aria-label="Filter by status"
              value={statusFilter}
              onChange={(val) => setStatusFilter(val as 'active' | 'archived' | 'all')}
              searchPlaceholder="Filter status..."
              className="w-40"
              options={[
                { value: 'active', label: 'Active only' },
                { value: 'archived', label: 'Archived only' },
                { value: 'all', label: 'All statuses' },
              ]}
            />
          </div>
        </div>

        {selectedIds.size > 0 ? (
          <div className="flex items-center justify-between rounded-xl border border-yellow-400/30 bg-yellow-400/10 px-4 py-2.5 text-sm">
            <span className="text-zinc-100">{selectedIds.size} selected</span>
            <div className="flex gap-2">
              <Button size="sm" variant="ghost" onClick={() => setSelectedIds(new Set())}>
                Clear
              </Button>
              <Button size="sm" variant="danger" onClick={() => void handleBulkArchive()}>
                Archive selected
              </Button>
            </div>
          </div>
        ) : null}

        <DataBoundary
          isLoading={listQuery.isLoading}
          isFetching={listQuery.isFetching}
          loadingLabel={`Loading ${kind} list...`}
          loadingFallback={<TableSkeleton rows={6} columns={4} />}
          error={listQuery.isError ? (errObj ?? new Error('Failed to load resources')) : null}
          data={items}
          isEmpty={(d) => d.length === 0}
          onRetry={() => void listQuery.refetch()}
          emptyFallback={
            <EmptyState
              title={`No ${kind} records yet`}
              description="Add records manually or import a CSV file."
              action={
                <div className="flex gap-2">
                  <Link href={`/resources/new?kind=${kind}`}>
                    <Button variant="primary">Add {kind}</Button>
                  </Link>
                  <Link href="/resources/import">
                    <Button variant="secondary">Import CSV</Button>
                  </Link>
                </div>
              }
            />
          }
        >
          {(rows) => (
            <div className="space-y-4">
              <TanStackDataTable data={rows} columns={columns} />
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-400">
                <span>
                  Showing {rows.length} of {total} {kind} record(s)
                </span>
                <div className="flex items-center gap-2">
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                  >
                    Previous
                  </Button>
                  <span className="font-mono text-zinc-300">
                    Page {page} of {totalPages}
                  </span>
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={page >= totalPages}
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  >
                    Next
                  </Button>
                </div>
              </div>
            </div>
          )}
        </DataBoundary>

        <ConfirmDialog
          open={Boolean(archiveTarget)}
          title={`Archive ${archiveTarget?.name ?? ''}?`}
          description="Archived resources cannot be used in new projects. Existing draft projects are flagged for review; published timetables remain unchanged."
          confirmLabel="Archive"
          destructive
          onCancel={() => setArchiveTarget(null)}
          onConfirm={() => void handleArchiveSingle()}
        />

        <ConfirmDialog
          open={Boolean(restoreTarget)}
          title={`Restore ${restoreTarget?.name ?? ''}?`}
          description="Restores this resource to the active library and re-checks department and availability readiness."
          confirmLabel="Restore"
          onCancel={() => setRestoreTarget(null)}
          onConfirm={() => void handleRestoreSingle()}
        />

        {exportOpen ? (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="export-dialog-title"
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
          >
            <Card className="w-full max-w-md">
              <CardContent className="space-y-4 p-6">
                <h2 id="export-dialog-title" className="text-lg font-semibold text-zinc-100">
                  Export {kind} library
                </h2>
                <p className="text-sm text-zinc-400">
                  {total} matching {kind} record(s) will be exported with current filters.
                </p>
                <div className="space-y-2">
                  <label htmlFor="export-fmt" className="mono-label block">
                    FORMAT
                  </label>
                  <Combobox
                    aria-label="Export format"
                    value={exportFormat}
                    onChange={(val) => setExportFormat(val as 'csv' | 'xlsx')}
                    searchPlaceholder="Select format..."
                    options={[
                      { value: 'csv', label: 'CSV (.csv)' },
                      { value: 'xlsx', label: 'Excel-compatible CSV (.csv)' },
                    ]}
                  />
                </div>
                <div className="flex justify-end gap-2">
                  <Button variant="secondary" onClick={() => setExportOpen(false)}>
                    Cancel
                  </Button>
                  <Button variant="primary" onClick={() => void handleExport()}>
                    Download export
                  </Button>
                </div>
              </CardContent>
            </Card>
          </div>
        ) : null}
      </main>
    </div>
  );
}
