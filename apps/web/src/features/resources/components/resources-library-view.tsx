'use client';

import * as React from 'react';
import Link from 'next/link';
import type { ResourceKind } from '@slotly/contracts';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { DataTable } from '@/components/ui/data-table';
import { EmptyState } from '@/components/ui/empty-state';
import { PageHeader } from '@/components/ui/page-header';
import { ProgressBar } from '@/components/ui/progress-bar';
import { StatusChip } from '@/components/ui/status-chip';
import { TopNav } from '@/components/ui/top-nav';
import { useToast } from '@/components/ui/toast';
import { apiFetch } from '@/lib/api-client';

interface AnyResourceRow {
  _id: string;
  kind: ResourceKind;
  name: string;
  facultyId?: string;
  code?: string;
  number?: string;
  building?: string;
  floor?: string;
  department?: string;
  ownerDepartment?: string;
  designation?: string;
  type?: string;
  capacity?: number;
  periodsPerWeek?: number;
  workload?: { minPeriods?: number; maxPeriods: number };
  fixedForSectionId?: string | null;
  archivedAt?: string | null;
}

export function ResourcesLibraryView() {
  const { pushToast } = useToast();
  const [kind, setKind] = React.useState<ResourceKind>('faculty');
  const [search, setSearch] = React.useState('');
  const [items, setItems] = React.useState<AnyResourceRow[]>([]);
  const [counts, setCounts] = React.useState({ faculty: 0, subjects: 0, rooms: 0 });
  const [exportOpen, setExportOpen] = React.useState(false);
  const [archiveTarget, setArchiveTarget] = React.useState<AnyResourceRow | null>(null);

  const load = React.useCallback(() => {
    apiFetch<{ faculty: number; subjects: number; rooms: number }>('/resources/counts')
      .then(setCounts)
      .catch(() => undefined);
    const qs = new URLSearchParams();
    if (search.trim()) qs.set('search', search.trim());
    apiFetch<AnyResourceRow[]>(`/resources/${kind}?${qs.toString()}`)
      .then(setItems)
      .catch(() => undefined);
  }, [kind, search]);

  React.useEffect(() => {
    load();
  }, [load]);

  async function handleArchive() {
    if (!archiveTarget) return;
    await apiFetch(`/resources/${archiveTarget.kind}/${archiveTarget._id}/archive`, {
      method: 'POST',
    });
    setArchiveTarget(null);
    pushToast('Resource archived (existing drafts flagged, published unchanged)', 'warning');
    load();
  }

  async function handleExport() {
    const csv = await apiFetch<string>('/resources/export', {
      method: 'POST',
      body: { kind, format: 'csv' },
    }).catch(() => '');
    setExportOpen(false);
    if (typeof csv === 'string' && csv.length > 0) {
      const blob = new Blob([csv], { type: 'text/csv' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${kind}-export.csv`;
      a.click();
      URL.revokeObjectURL(url);
    }
    pushToast('Export downloaded', 'success');
  }

  return (
    <div className="min-h-screen pb-16">
      <TopNav role="DESIGNER" />
      <main className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6">
        <PageHeader
          eyebrow="SETUP / RESOURCE LIBRARY"
          title="Resource library"
          description="Labs are rooms with a laboratory type and equipment. One record per physical space."
          actions={
            <>
              <Link href="/resources/availability">
                <Button variant="secondary">Availability</Button>
              </Link>
              <Link href="/resources/import">
                <Button variant="secondary">Import CSV</Button>
              </Link>
              <Button variant="secondary" onClick={() => setExportOpen(true)}>
                Export
              </Button>
              <Link href={`/resources/new?kind=${kind}`}>
                <Button variant="primary">
                  Add {kind === 'faculty' ? 'faculty' : kind === 'subject' ? 'subject' : 'room'}
                </Button>
              </Link>
            </>
          }
        />

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-2">
            {(
              [
                { id: 'faculty', label: `Faculty Â· ${counts.faculty}` },
                { id: 'subject', label: `Subjects Â· ${counts.subjects}` },
                { id: 'room', label: `Rooms & Labs Â· ${counts.rooms}` },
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
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search..."
            className="w-64 rounded-lg border border-white/15 bg-zinc-950 px-3 py-1.5 text-sm text-zinc-100"
          />
        </div>

        <DataTable
          rowKey={(r) => r._id}
          rows={items}
          empty={
            <EmptyState
              title={`No ${kind} records yet`}
              description="Add records manually or import a CSV file."
              action={
                <Link href={`/resources/new?kind=${kind}`}>
                  <Button variant="primary">Add {kind}</Button>
                </Link>
              }
            />
          }
          columns={[
            {
              key: 'name',
              header: kind === 'room' ? 'Room' : 'Name',
              render: (r) => (
                <Link
                  href={`/resources/${r.kind}/${r._id}`}
                  className="font-medium text-zinc-100 hover:text-yellow-400"
                >
                  {r.name}
                  <div className="font-mono text-xs text-zinc-400">
                    {r.facultyId ?? r.code ?? `${r.building ?? ''} Â· ${r.number ?? ''}`}
                  </div>
                </Link>
              ),
            },
            {
              key: 'dept',
              header: kind === 'room' ? 'Type Â· Capacity' : 'Department',
              render: (r) =>
                kind === 'room'
                  ? `${r.type ?? 'classroom'} Â· Cap ${r.capacity ?? 0}`
                  : (r.department ?? 'â€”'),
            },
            {
              key: 'load',
              header: kind === 'faculty' ? 'Workload' : kind === 'subject' ? 'Periods/wk' : 'Usage',
              render: (r) =>
                kind === 'faculty' ? (
                  <div className="w-36 space-y-1">
                    <div className="font-mono text-xs text-zinc-300">
                      0 / {r.workload?.maxPeriods ?? 20}
                    </div>
                    <ProgressBar value={0} />
                  </div>
                ) : kind === 'subject' ? (
                  <span className="font-mono text-xs">{r.periodsPerWeek ?? 0} periods</span>
                ) : r.type === 'faculty_room' ? (
                  <span className="text-xs text-zinc-400">Not a teaching room</span>
                ) : r.fixedForSectionId ? (
                  <span className="text-xs text-zinc-200">Fixed for {r.fixedForSectionId}</span>
                ) : (
                  <span className="text-xs text-zinc-400">Shared</span>
                ),
            },
            {
              key: 'status',
              header: 'Status',
              render: (r) => (
                <StatusChip
                  tone={r.archivedAt ? 'neutral' : 'success'}
                  label={r.archivedAt ? 'Archived' : 'Active'}
                />
              ),
            },
            {
              key: 'actions',
              header: 'Actions',
              render: (r) => (
                <div className="flex gap-2">
                  <Link href={`/resources/${r.kind}/${r._id}`}>
                    <Button size="sm" variant="secondary">
                      Details
                    </Button>
                  </Link>
                  {!r.archivedAt ? (
                    <Button size="sm" variant="ghost" onClick={() => setArchiveTarget(r)}>
                      Archive
                    </Button>
                  ) : null}
                </div>
              ),
            },
          ]}
        />

        {kind === 'room' ? (
          <p className="text-xs text-zinc-500">
            Faculty rooms and staff cabins are listed but are never used for teaching.
          </p>
        ) : null}
      </main>

      <ConfirmDialog
        open={Boolean(archiveTarget)}
        title={`Archive ${archiveTarget?.name ?? 'resource'}?`}
        description="Archived resources cannot be used in new projects. Existing drafts will be flagged; published timetables never change."
        confirmLabel="Archive"
        destructive
        onConfirm={() => void handleArchive()}
        onCancel={() => setArchiveTarget(null)}
      />

      {exportOpen ? (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
        >
          <Card className="w-full max-w-md">
            <CardContent className="space-y-4 p-6">
              <h2 className="text-lg font-semibold text-zinc-100">Export resources</h2>
              <p className="text-sm text-zinc-400">
                Export {items.length} {kind} records as CSV.
              </p>
              <div className="flex justify-end gap-2">
                <Button variant="secondary" onClick={() => setExportOpen(false)}>
                  Cancel
                </Button>
                <Button variant="primary" onClick={() => void handleExport()}>
                  Download CSV
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      ) : null}
    </div>
  );
}
