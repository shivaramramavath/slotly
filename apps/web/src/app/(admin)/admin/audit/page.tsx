'use client';

import * as React from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { PageHeader } from '@/components/ui/page-header';
import { TopNav } from '@/components/ui/top-nav';
import { apiFetch } from '@/shared/api/api-client';
import { clientEnv } from '@/config/env';

interface PlatformAuditRow {
  _id: string;
  actorId: string;
  action: string;
  targetType: string;
  targetId: string;
  createdAt: string;
}

export default function PlatformAuditLogPage() {
  const [rows, setRows] = React.useState<PlatformAuditRow[]>([]);
  const [search, setSearch] = React.useState('');
  const apiBase = clientEnv.apiUrl;

  React.useEffect(() => {
    const q = search.trim() ? `?search=${encodeURIComponent(search.trim())}` : '';
    apiFetch<PlatformAuditRow[]>(`/platform/audit-log${q}`)
      .then(setRows)
      .catch(() => undefined);
  }, [search]);

  return (
    <div className="min-h-screen pb-16">
      <TopNav role="SUPER_ADMIN" institutionName="Platform console" />
      <main className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6">
        <PageHeader
          eyebrow="SUPER ADMIN · ALL INSTITUTIONS"
          title="Audit log"
          description="Platform actions by Super Admins."
          actions={
            <a href={`${apiBase}/platform/audit-log/export`}>
              <Button variant="secondary">Export CSV</Button>
            </a>
          }
        />

        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search action or target"
          className="w-full rounded border border-white/15 bg-black px-3 py-2 text-sm text-zinc-100"
        />

        <Card>
          <CardContent className="space-y-3 p-6 text-xs">
            <div className="grid grid-cols-[140px_140px_1fr_1fr] gap-2 border-b border-white/10 pb-2 text-[11px] uppercase tracking-wider text-zinc-400">
              <span>Time</span>
              <span>Actor</span>
              <span>Action</span>
              <span>Target</span>
            </div>
            {rows.map((r) => (
              <div
                key={r._id}
                className="grid grid-cols-[140px_140px_1fr_1fr] gap-2 border-b border-white/5 py-2 last:border-none"
              >
                <span className="font-mono text-zinc-400">
                  {new Date(r.createdAt).toLocaleString()}
                </span>
                <span className="truncate text-zinc-200">{r.actorId}</span>
                <span className="text-zinc-100">{r.action}</span>
                <span className="truncate text-zinc-400">
                  {r.targetType} · {r.targetId}
                </span>
              </div>
            ))}
            {rows.length === 0 ? (
              <p className="text-zinc-500">No platform audit entries yet.</p>
            ) : null}
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
