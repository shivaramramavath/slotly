'use client';

import * as React from 'react';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { PageHeader } from '@/components/ui/page-header';
import { TopNav } from '@/components/ui/top-nav';
import { apiFetch } from '@/shared/api/api-client';

interface UsageDto {
  queuedCount: number;
  avgGenerationMs: number;
  failedJobs: Array<{
    _id: string;
    runCode: string;
    projectName: string;
    reason: string;
  }>;
  recentJobs: Array<{
    _id: string;
    runCode: string;
    projectName: string;
    status: string;
    elapsedMs: number | null;
  }>;
}

export default function PlatformUsagePage() {
  const [data, setData] = React.useState<UsageDto | null>(null);

  React.useEffect(() => {
    apiFetch<UsageDto>('/platform/usage').then(setData).catch(() => undefined);
  }, []);

  return (
    <div className="min-h-screen pb-16">
      <TopNav role="SUPER_ADMIN" institutionName="Platform console" />
      <main className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6">
        <PageHeader
          eyebrow="SUPER ADMIN · ALL INSTITUTIONS"
          title="Usage and activity"
          description="Usage, queues and jobs across all institutions. Never shows timetable content."
        />

        <div className="grid gap-4 sm:grid-cols-3">
          <Card>
            <CardContent className="p-4">
              <p className="mono-label text-zinc-500">QUEUE</p>
              <p className="mt-1 text-3xl font-semibold text-zinc-100">
                {data?.queuedCount ?? 0} waiting
              </p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <p className="mono-label text-zinc-500">AVG GENERATION</p>
              <p className="mt-1 text-3xl font-semibold text-zinc-100">
                {data ? `${(data.avgGenerationMs / 1000).toFixed(1)}s` : '—'}
              </p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <p className="mono-label text-zinc-500">FAILED JOBS</p>
              <p className="mt-1 text-3xl font-semibold text-amber-400">
                {data?.failedJobs.length ?? 0}
              </p>
            </CardContent>
          </Card>
        </div>

        <div className="grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader title="Failed jobs" />
            <CardContent className="space-y-3 text-xs">
              {(data?.failedJobs ?? []).map((f) => (
                <div
                  key={f._id}
                  className="flex items-center justify-between border-b border-white/5 pb-2 last:border-none"
                >
                  <div>
                    <p className="text-zinc-100">
                      {f.runCode} · {f.projectName}
                    </p>
                    <p className="text-zinc-400">{f.reason}</p>
                  </div>
                  <span className="mono-label text-red-400">FAILED</span>
                </div>
              ))}
              {(data?.failedJobs.length ?? 0) === 0 ? (
                <p className="text-zinc-500">No failed jobs.</p>
              ) : null}
            </CardContent>
          </Card>

          <Card>
            <CardHeader title="Recent jobs" />
            <CardContent className="space-y-3 text-xs">
              {(data?.recentJobs ?? []).map((r) => (
                <div
                  key={r._id}
                  className="flex items-center justify-between border-b border-white/5 pb-2 last:border-none"
                >
                  <span className="text-zinc-100">
                    {r.runCode} · {r.projectName}
                  </span>
                  <span className="mono-label text-zinc-400">
                    {r.status} {r.elapsedMs ? `(${(r.elapsedMs / 1000).toFixed(1)}s)` : ''}
                  </span>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      </main>
    </div>
  );
}
