'use client';

import * as React from 'react';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { PageHeader } from '@/components/ui/page-header';
import { TopNav } from '@/components/ui/top-nav';
import { apiFetch } from '@/lib/api-client';

interface InsightsDto {
  term: string;
  efficiencyPercent: number;
  conflictsCount: number;
  unallocatedSubjectsCount: number;
  avgFreePeriods: number;
  facultyWorkload: Array<{ id: string; name: string; percent: number }>;
  roomUtilisation: Array<{ id: string; name: string; percent: number }>;
  periodHeatmap: number[][];
  needsAttention: Array<{ tone: 'warning' | 'success'; message: string }>;
}

export default function AnalyticsInsightsPage() {
  const [term, setTerm] = React.useState<'this' | 'last'>('this');
  const [data, setData] = React.useState<InsightsDto | null>(null);

  React.useEffect(() => {
    apiFetch<InsightsDto>(`/analytics/insights?term=${term}`)
      .then(setData)
      .catch(() => undefined);
  }, [term]);

  return (
    <div className="min-h-screen pb-16">
      <TopNav role="DESIGNER" />
      <main className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6">
        <PageHeader
          eyebrow="ANALYTICS"
          title="Timetable insights"
          description={term === 'this' ? 'Current term · all departments' : 'Last term · all departments'}
          actions={
            <div className="flex items-center gap-2">
              <Button
                variant={term === 'this' ? 'primary' : 'secondary'}
                onClick={() => setTerm('this')}
              >
                This term
              </Button>
              <Button
                variant={term === 'last' ? 'primary' : 'secondary'}
                onClick={() => setTerm('last')}
              >
                Last term
              </Button>
              <Link href="/analytics/reports">
                <Button variant="secondary">Reports</Button>
              </Link>
            </div>
          }
        />

        <div className="grid gap-4 sm:grid-cols-4">
          <Card>
            <CardContent className="p-4">
              <p className="mono-label text-zinc-500">EFFICIENCY</p>
              <p className="mt-1 text-3xl font-semibold text-zinc-100">
                {data?.efficiencyPercent ?? 0}%
              </p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <p className="mono-label text-zinc-500">CONFLICTS</p>
              <p className="mt-1 text-3xl font-semibold text-zinc-100">
                {data?.conflictsCount ?? 0}
              </p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <p className="mono-label text-zinc-500">UNALLOCATED SUBJECTS</p>
              <p className="mt-1 text-3xl font-semibold text-zinc-100">
                {data?.unallocatedSubjectsCount ?? 0}
              </p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <p className="mono-label text-zinc-500">AVG FREE PERIODS</p>
              <p className="mt-1 text-3xl font-semibold text-zinc-100">
                {data?.avgFreePeriods ?? 0}
              </p>
            </CardContent>
          </Card>
        </div>

        <div className="grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader title="Faculty workload" />
            <CardContent className="space-y-3 text-xs">
              {(data?.facultyWorkload ?? []).map((f) => (
                <div key={f.id} className="grid grid-cols-[120px_1fr_40px] items-center gap-3">
                  <span className="truncate text-zinc-200">{f.name}</span>
                  <div className="h-2 rounded-full bg-zinc-800">
                    <div
                      className="h-2 rounded-full bg-zinc-300"
                      style={{ width: `${f.percent}%` }}
                    />
                  </div>
                  <span className="font-mono text-right text-zinc-400">{f.percent}%</span>
                </div>
              ))}
              {(data?.facultyWorkload.length ?? 0) === 0 ? (
                <p className="text-zinc-500">No faculty workload data yet.</p>
              ) : null}
            </CardContent>
          </Card>

          <Card>
            <CardHeader title="Room utilisation" />
            <CardContent className="flex h-44 items-end gap-3 pt-6">
              {(data?.roomUtilisation ?? []).map((r) => (
                <div key={r.id} className="flex flex-1 flex-col items-center gap-2">
                  <div className="flex h-28 w-full items-end rounded bg-zinc-900">
                    <div
                      className="w-full rounded bg-zinc-400"
                      style={{ height: `${Math.max(8, r.percent)}%` }}
                    />
                  </div>
                  <span className="mono-label truncate text-[10px] text-zinc-400">{r.name}</span>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>

        <div className="grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader title="Period utilisation" />
            <CardContent className="space-y-1.5">
              {(data?.periodHeatmap ?? []).map((row, rIdx) => (
                <div key={rIdx} className="grid grid-cols-5 gap-1.5">
                  {row.map((val, cIdx) => (
                    <div
                      key={cIdx}
                      className="h-6 rounded"
                      style={{
                        backgroundColor: `rgba(212, 212, 216, ${Math.max(0.12, val / 100)})`,
                      }}
                      title={`P${rIdx + 1}: ${val}%`}
                    />
                  ))}
                </div>
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader title="Needs attention" />
            <CardContent className="space-y-3 text-sm">
              {(data?.needsAttention ?? []).map((item, idx) => (
                <div key={idx} className="border-b border-white/5 pb-2 last:border-none">
                  <span
                    className={
                      item.tone === 'warning' ? 'text-amber-300' : 'text-emerald-400'
                    }
                  >
                    ● {item.message}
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
