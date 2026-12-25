'use client';

import * as React from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { PageHeader } from '@/components/ui/page-header';
import { TopNav } from '@/components/ui/top-nav';
import { apiFetch } from '@/shared/api/api-client';

interface InstitutionRow {
  _id: string;
  name: string;
  designerName: string;
  usersCount: number;
  status: 'ACTIVE' | 'SUSPENDED' | 'DEACTIVATED';
}

export default function PlatformInstitutionsPage() {
  const [rows, setRows] = React.useState<InstitutionRow[]>([]);
  const [statusFilter, setStatusFilter] = React.useState('ALL');
  const [search, setSearch] = React.useState('');
  const [actionTarget, setActionTarget] = React.useState<{
    inst: InstitutionRow;
    action: 'SUSPEND' | 'REACTIVATE' | 'DEACTIVATE';
  } | null>(null);
  const [reason, setReason] = React.useState('');

  const load = React.useCallback(() => {
    const q = new URLSearchParams();
    if (statusFilter !== 'ALL') q.set('status', statusFilter);
    if (search.trim()) q.set('search', search.trim());
    apiFetch<InstitutionRow[]>(`/platform/institutions?${q.toString()}`)
      .then(setRows)
      .catch(() => undefined);
  }, [search, statusFilter]);

  React.useEffect(() => {
    load();
  }, [load]);

  const confirmAction = async () => {
    if (!actionTarget) return;
    await apiFetch(`/platform/institutions/${actionTarget.inst._id}/status`, {
      method: 'POST',
      body: JSON.stringify({ action: actionTarget.action, reason }),
    });
    setActionTarget(null);
    setReason('');
    load();
  };

  return (
    <div className="min-h-screen pb-16">
      <TopNav role="SUPER_ADMIN" institutionName="Platform console" />
      <main className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6">
        <PageHeader
          eyebrow="SUPER ADMIN · ALL INSTITUTIONS"
          title="Institutions"
          description="Institution accounts created by their first Designer."
        />

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex gap-2">
            {['ALL', 'ACTIVE', 'SUSPENDED', 'DEACTIVATED'].map((s) => (
              <Button
                key={s}
                variant={statusFilter === s ? 'primary' : 'secondary'}
                onClick={() => setStatusFilter(s)}
              >
                {s.charAt(0) + s.slice(1).toLowerCase()}
              </Button>
            ))}
          </div>
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search institutions"
            className="rounded border border-white/15 bg-black px-3 py-1.5 text-sm text-zinc-100"
          />
        </div>

        <Card>
          <CardContent className="space-y-3 p-6 text-sm">
            <div className="grid grid-cols-[1.5fr_1fr_80px_120px_180px] gap-2 border-b border-white/10 pb-2 text-[11px] uppercase tracking-wider text-zinc-400">
              <span>Institution</span>
              <span>Designer</span>
              <span>Users</span>
              <span>Status</span>
              <span className="text-right">Actions</span>
            </div>
            {rows.map((inst) => (
              <div
                key={inst._id}
                className="grid grid-cols-[1.5fr_1fr_80px_120px_180px] items-center gap-2 border-b border-white/5 py-2.5 text-xs last:border-none"
              >
                <span className="text-zinc-100">{inst.name}</span>
                <span className="text-zinc-300">{inst.designerName}</span>
                <span className="text-zinc-300">{inst.usersCount}</span>
                <span
                  className={
                    inst.status === 'ACTIVE'
                      ? 'text-emerald-400'
                      : inst.status === 'SUSPENDED'
                        ? 'text-amber-400'
                        : 'text-zinc-500'
                  }
                >
                  ● {inst.status}
                </span>
                <div className="flex justify-end gap-2">
                  {inst.status === 'ACTIVE' ? (
                    <>
                      <Button
                        variant="secondary"
                        onClick={() => setActionTarget({ inst, action: 'SUSPEND' })}
                      >
                        Suspend
                      </Button>
                      <Button
                        variant="secondary"
                        onClick={() => setActionTarget({ inst, action: 'DEACTIVATE' })}
                      >
                        Deactivate
                      </Button>
                    </>
                  ) : (
                    <Button
                      variant="secondary"
                      onClick={() => setActionTarget({ inst, action: 'REACTIVATE' })}
                    >
                      Reactivate
                    </Button>
                  )}
                </div>
              </div>
            ))}
            <p className="pt-2 text-xs text-zinc-500">
              Suspended or deactivated accounts cannot sign in. Timetable content stays private to
              each institution.
            </p>
          </CardContent>
        </Card>

        {actionTarget ? (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
            <Card className="w-full max-w-md border-white/15 bg-zinc-950">
              <CardHeader
                title={`${actionTarget.action.charAt(0) + actionTarget.action.slice(1).toLowerCase()} ${actionTarget.inst.name}?`}
                subtitle="This action is audit-logged and immediately affects all users in this institution."
              />
              <CardContent className="space-y-4 text-sm">
                <div className="space-y-1">
                  <label className="mono-label text-zinc-400">MANDATORY REASON</label>
                  <input
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    placeholder="Reason for status change..."
                    className="w-full rounded border border-white/15 bg-black px-3 py-2 text-sm text-zinc-100"
                  />
                </div>
                <div className="flex justify-end gap-2">
                  <Button variant="secondary" onClick={() => setActionTarget(null)}>
                    Cancel
                  </Button>
                  <Button
                    variant="primary"
                    disabled={reason.trim().length < 3}
                    onClick={() => void confirmAction()}
                  >
                    Confirm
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
