'use client';

import * as React from 'react';
import { Button } from '@/components/ui/button';
import { DataTable } from '@/components/ui/data-table';
import { PageHeader } from '@/components/ui/page-header';
import { TopNav } from '@/components/ui/top-nav';
import { apiFetch } from '@/shared/api/api-client';
import { clientEnv } from '@/config/env';

interface AuditRow {
  id: string;
  actorId: string;
  actorRole: string;
  action: string;
  targetType: string;
  targetId: string;
  requestId?: string;
  createdAt: string;
}

export default function AuditLogPage() {
  const [entries, setEntries] = React.useState<AuditRow[]>([]);
  const [actionFilter, setActionFilter] = React.useState('');

  const load = React.useCallback(() => {
    const qs = new URLSearchParams();
    if (actionFilter.trim()) qs.set('action', actionFilter.trim());
    apiFetch<{ entries: AuditRow[] }>(`/audit-logs?${qs.toString()}`)
      .then((res) => setEntries(res.entries))
      .catch(() => undefined);
  }, [actionFilter]);

  React.useEffect(() => {
    load();
  }, [load]);

  const apiBase = clientEnv.apiUrl;

  return (
    <div className="min-h-screen pb-16">
      <TopNav role="DESIGNER" />
      <main className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6">
        <PageHeader
          eyebrow="MANAGE / AUDIT LOG"
          title="Audit log"
          description="Immutable record of institution configuration, people, and publish events."
          actions={
            <a href={`${apiBase}/audit-logs/export`} target="_blank" rel="noreferrer">
              <Button variant="secondary">Export CSV</Button>
            </a>
          }
        />

        <div className="flex gap-2">
          <input
            value={actionFilter}
            onChange={(e) => setActionFilter(e.target.value)}
            placeholder="Filter by action (e.g. STRUCTURE_UPDATED)"
            className="w-80 rounded-lg border border-white/15 bg-zinc-950 px-3 py-1.5 text-sm text-zinc-100"
          />
        </div>

        <DataTable
          rowKey={(r) => r.id}
          rows={entries}
          columns={[
            {
              key: 'time',
              header: 'Time',
              render: (r) => new Date(r.createdAt).toLocaleString(),
            },
            { key: 'action', header: 'Action', render: (r) => r.action },
            {
              key: 'actor',
              header: 'Actor',
              render: (r) => `${r.actorId} (${r.actorRole})`,
            },
            {
              key: 'target',
              header: 'Target',
              render: (r) => `${r.targetType}:${r.targetId}`,
            },
          ]}
        />
      </main>
    </div>
  );
}
