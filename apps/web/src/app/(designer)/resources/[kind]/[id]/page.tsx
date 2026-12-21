'use client';

import * as React from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { PageHeader } from '@/components/ui/page-header';
import { StatusChip } from '@/components/ui/status-chip';
import { TopNav } from '@/components/ui/top-nav';
import { useToast } from '@/components/ui/toast';
import { ApiClientError, apiFetch } from '@/lib/api-client';

export default function ResourceDetailsPage() {
  const params = useParams<{ kind: string; id: string }>();
  const router = useRouter();
  const { pushToast } = useToast();
  const [item, setItem] = React.useState<Record<string, unknown> | null>(null);
  const [usage, setUsage] = React.useState<{ current: unknown[]; historical: unknown[] }>({
    current: [],
    historical: [],
  });

  React.useEffect(() => {
    apiFetch<Record<string, unknown>>(`/resources/${params.kind}/${params.id}`)
      .then(setItem)
      .catch(() => undefined);
    apiFetch<{ current: unknown[]; historical: unknown[] }>(
      `/resources/${params.kind}/${params.id}/usage`,
    )
      .then(setUsage)
      .catch(() => undefined);
  }, [params.kind, params.id]);

  async function handleDelete() {
    try {
      await apiFetch(`/resources/${params.kind}/${params.id}`, { method: 'DELETE' });
      pushToast('Resource permanently deleted', 'warning');
      router.push('/resources');
    } catch (err) {
      pushToast(err instanceof ApiClientError ? err.message : 'Cannot delete', 'error');
    }
  }

  if (!item) {
    return (
      <div className="min-h-screen">
        <TopNav role="DESIGNER" />
        <main className="mx-auto max-w-5xl px-4 py-8 text-sm text-zinc-400">Loading...</main>
      </div>
    );
  }

  const workload = item.workload as { maxPeriods?: number } | undefined;
  const approxHours = workload?.maxPeriods ? Math.round((workload.maxPeriods * 50) / 60) : 0;

  return (
    <div className="min-h-screen pb-16">
      <TopNav role="DESIGNER" />
      <main className="mx-auto max-w-5xl space-y-6 px-4 py-8 sm:px-6">
        <PageHeader
          eyebrow={`RESOURCE LIBRARY / ${params.kind.toUpperCase()}`}
          title={String(item.name ?? 'Resource')}
          description={String(item.facultyId ?? item.code ?? item.number ?? '')}
          actions={
            <>
              <Link href="/resources/availability">
                <Button variant="secondary">Manage availability</Button>
              </Link>
              <Button variant="danger" onClick={() => void handleDelete()}>
                Delete (if unused)
              </Button>
            </>
          }
        />

        <div className="grid gap-4 sm:grid-cols-3">
          <Card>
            <CardContent className="p-4">
              <p className="mono-label">STATUS</p>
              <div className="mt-2">
                <StatusChip
                  tone={item.archivedAt ? 'neutral' : 'success'}
                  label={item.archivedAt ? 'Archived' : 'Active'}
                />
              </div>
            </CardContent>
          </Card>
          {params.kind === 'faculty' && workload ? (
            <Card>
              <CardContent className="p-4">
                <p className="mono-label">WEEKLY WORKLOAD</p>
                <p className="mt-1 text-xl font-semibold text-zinc-100">
                  0 / {workload.maxPeriods}
                </p>
                <p className="text-xs text-zinc-500">periods per week · ≈ {approxHours} hours</p>
              </CardContent>
            </Card>
          ) : null}
          <Card>
            <CardContent className="p-4">
              <p className="mono-label">USED IN PROJECTS</p>
              <p className="mt-1 text-xl font-semibold text-zinc-100">
                {usage.current.length} current · {usage.historical.length} historical
              </p>
            </CardContent>
          </Card>
        </div>

        <Card>
          <CardHeader>
            <span className="mono-label">PROFILE DETAILS</span>
          </CardHeader>
          <CardContent className="p-5">
            <pre className="overflow-x-auto text-xs text-zinc-300">
              {JSON.stringify(item, null, 2)}
            </pre>
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
