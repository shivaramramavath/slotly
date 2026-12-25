'use client';

import * as React from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { PageHeader } from '@/components/ui/page-header';
import { TopNav } from '@/components/ui/top-nav';
import { apiFetch } from '@/shared/api/api-client';

interface PlatformOverviewDto {
  institutionsCount: number;
  activeUsersCount: number;
  generationsToday: number;
  failedJobsCount: number;
  newestInstitutions: Array<{ _id: string; name: string; plan: string }>;
  weeklyGenerations: number[];
}

export default function PlatformOverviewPage() {
  const [data, setData] = React.useState<PlatformOverviewDto | null>(null);

  React.useEffect(() => {
    apiFetch<PlatformOverviewDto>('/platform/overview').then(setData).catch(() => undefined);
  }, []);

  const days = ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'];
  const maxVal = Math.max(1, ...(data?.weeklyGenerations ?? [1]));

  return (
    <div className="min-h-screen pb-16">
      <TopNav role="SUPER_ADMIN" institutionName="Platform console" />
      <main className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6">
        <PageHeader
          eyebrow="SUPER ADMIN · ALL INSTITUTIONS"
          title="Platform overview"
          description="Usage and health across Slotly."
          actions={
            <Button variant="secondary" onClick={() => window.print()}>
              Export report
            </Button>
          }
        />

        <div className="grid gap-4 sm:grid-cols-4">
          <Card>
            <CardContent className="p-4">
              <p className="mono-label text-zinc-500">INSTITUTIONS</p>
              <p className="mt-1 text-3xl font-semibold text-zinc-100">
                {data?.institutionsCount ?? 0}
              </p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <p className="mono-label text-zinc-500">ACTIVE USERS</p>
              <p className="mt-1 text-3xl font-semibold text-zinc-100">
                {data?.activeUsersCount ?? 0}
              </p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <p className="mono-label text-zinc-500">GENERATIONS TODAY</p>
              <p className="mt-1 text-3xl font-semibold text-zinc-100">
                {data?.generationsToday ?? 0}
              </p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <p className="mono-label text-zinc-500">FAILED JOBS</p>
              <p className="mt-1 text-3xl font-semibold text-amber-400">
                {data?.failedJobsCount ?? 0}
              </p>
            </CardContent>
          </Card>
        </div>

        <div className="grid gap-6 lg:grid-cols-[1.3fr_1fr]">
          <Card>
            <CardHeader title="Generations this week" />
            <CardContent className="flex h-48 items-end gap-3 pt-6">
              {(data?.weeklyGenerations ?? [0, 0, 0, 0, 0, 0, 0]).map((val, idx) => (
                <div key={days[idx]} className="flex flex-1 flex-col items-center gap-2">
                  <div className="flex h-32 w-full items-end rounded bg-zinc-900">
                    <div
                      className="w-full rounded bg-zinc-400"
                      style={{ height: `${Math.max(8, Math.round((val / maxVal) * 100))}%` }}
                    />
                  </div>
                  <span className="mono-label text-[10px] text-zinc-500">{days[idx]}</span>
                </div>
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader title="Newest institutions" />
            <CardContent className="space-y-3 text-sm">
              {(data?.newestInstitutions ?? []).map((inst) => (
                <div
                  key={inst._id}
                  className="flex items-center justify-between border-b border-white/5 pb-2 last:border-none"
                >
                  <span className="text-zinc-100">{inst.name}</span>
                  <span className="mono-label text-xs text-zinc-400">{inst.plan}</span>
                </div>
              ))}
              {(data?.newestInstitutions.length ?? 0) === 0 ? (
                <p className="text-xs text-zinc-500">No institutions created yet.</p>
              ) : null}
            </CardContent>
          </Card>
        </div>
      </main>
    </div>
  );
}
