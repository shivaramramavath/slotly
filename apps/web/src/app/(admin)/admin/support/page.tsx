'use client';

import * as React from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { PageHeader } from '@/components/ui/page-header';
import { StatusChip } from '@/components/ui/status-chip';
import { TopNav } from '@/components/ui/top-nav';
import { apiFetch } from '@/shared/api/api-client';

interface SupportCaseDto {
  _id: string;
  institutionName: string;
  subject: string;
  description: string;
  status: string;
  createdAt: string;
}

interface SupportGrantDto {
  _id: string;
  institutionId: string;
  reason: string;
  expiresAt: string;
  revokedAt: string | null;
}

export default function PlatformSupportPage() {
  const [cases, setCases] = React.useState<SupportCaseDto[]>([]);
  const [grants, setGrants] = React.useState<SupportGrantDto[]>([]);
  const [inspected, setInspected] = React.useState<{
    institution: { name: string; status: string } | null;
    projects: Array<{ _id: string; name: string; term: string; status: string }>;
  } | null>(null);
  const [instId, setInstId] = React.useState('');
  const [subject, setSubject] = React.useState('');
  const [description, setDescription] = React.useState('');

  const load = React.useCallback(() => {
    apiFetch<SupportCaseDto[]>('/platform/support/cases').then(setCases).catch(() => undefined);
    apiFetch<SupportGrantDto[]>('/platform/support/grants').then(setGrants).catch(() => undefined);
  }, []);

  React.useEffect(() => {
    load();
  }, [load]);

  const openCase = async () => {
    await apiFetch('/platform/support/cases', {
      method: 'POST',
      body: JSON.stringify({ institutionId: instId, subject, description }),
    });
    setInstId('');
    setSubject('');
    setDescription('');
    load();
  };

  const inspectGrant = async (grantId: string) => {
    const res = await apiFetch<{
      institution: { name: string; status: string } | null;
      projects: Array<{ _id: string; name: string; term: string; status: string }>;
    }>(`/platform/support/grants/${grantId}/inspect`);
    setInspected(res);
  };

  return (
    <div className="min-h-screen pb-16">
      <TopNav role="SUPER_ADMIN" institutionName="Platform console" />
      <main className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6">
        <PageHeader
          eyebrow="SUPER ADMIN · SUPPORT"
          title="Support"
          description="Cases and time-boxed, consented, audited support access grants."
        />

        {inspected ? (
          <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-4 text-sm text-amber-200">
            <div className="flex items-center justify-between">
              <span>
                ● Read-only support inspection active for{' '}
                <strong>{inspected.institution?.name}</strong> (every access is audit-logged)
              </span>
              <Button variant="secondary" onClick={() => setInspected(null)}>
                Exit inspection
              </Button>
            </div>
            <div className="mt-3 space-y-1 text-xs text-zinc-200">
              {inspected.projects.map((p) => (
                <div key={p._id}>
                  {p.name} · {p.term} · {p.status}
                </div>
              ))}
            </div>
          </div>
        ) : null}

        <div className="grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader title="Support cases" />
            <CardContent className="space-y-4 text-xs">
              {cases.map((c) => (
                <div key={c._id} className="border-b border-white/5 pb-3 last:border-none">
                  <div className="flex items-center justify-between">
                    <span className="font-medium text-zinc-100">{c.subject}</span>
                    <StatusChip tone="info" label={c.status} />
                  </div>
                  <p className="text-zinc-400">{c.institutionName}</p>
                  <p className="mt-1 text-zinc-300">{c.description}</p>
                </div>
              ))}
              {cases.length === 0 ? <p className="text-zinc-500">No open support cases.</p> : null}

              <div className="space-y-2 border-t border-white/10 pt-3">
                <p className="mono-label text-zinc-400">OPEN SUPPORT CASE</p>
                <input
                  value={instId}
                  onChange={(e) => setInstId(e.target.value)}
                  placeholder="Institution ID"
                  className="w-full rounded border border-white/15 bg-black px-3 py-1.5 text-zinc-100"
                />
                <input
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="Case subject"
                  className="w-full rounded border border-white/15 bg-black px-3 py-1.5 text-zinc-100"
                />
                <input
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Description"
                  className="w-full rounded border border-white/15 bg-black px-3 py-1.5 text-zinc-100"
                />
                <Button
                  variant="primary"
                  disabled={!instId || subject.length < 3 || description.length < 5}
                  onClick={() => void openCase()}
                >
                  Open case
                </Button>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader
              title="Time-boxed support access grants"
              subtitle="Super Admin has zero access to institution content without an active Designer grant."
            />
            <CardContent className="space-y-3 text-xs">
              {grants.map((g) => {
                const active = !g.revokedAt && new Date(g.expiresAt) > new Date();
                return (
                  <div
                    key={g._id}
                    className="flex items-center justify-between border-b border-white/5 pb-3 last:border-none"
                  >
                    <div>
                      <p className="text-zinc-100">Institution: {g.institutionId}</p>
                      <p className="text-zinc-400">{g.reason}</p>
                      <p className="text-zinc-500">
                        Expires: {new Date(g.expiresAt).toLocaleString()}
                      </p>
                    </div>
                    <Button
                      variant="secondary"
                      disabled={!active}
                      onClick={() => void inspectGrant(g._id)}
                    >
                      {active ? 'Inspect read-only' : 'Expired'}
                    </Button>
                  </div>
                );
              })}
              {grants.length === 0 ? (
                <p className="text-zinc-500">No support access grants issued.</p>
              ) : null}
            </CardContent>
          </Card>
        </div>
      </main>
    </div>
  );
}
