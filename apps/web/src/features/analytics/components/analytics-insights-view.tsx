'use client';

import * as React from 'react';
import Link from 'next/link';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { AlertTriangle, CheckCircle2 } from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { PageHeader } from '@/components/ui/page-header';
import { TopNav } from '@/components/ui/top-nav';
import { ApiClientError, apiFetch } from '@/shared/api/api-client';
import { DataBoundary } from '@/shared/data-states/DataBoundary';
import { CardSkeleton, ChartSkeleton, StatCardSkeleton } from '@/shared/ui/skeletons';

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

const TOOLTIP_STYLE: React.CSSProperties = {
  backgroundColor: '#111113',
  border: '1px solid rgba(255,255,255,0.15)',
  borderRadius: '0.5rem',
  color: '#f4f4f5',
  fontSize: '12px',
};

export function AnalyticsInsightsView() {
  const [term, setTerm] = React.useState<'this' | 'last'>('this');

  const query = useQuery({
    queryKey: ['analytics', 'insights', term],
    queryFn: () => apiFetch<InsightsDto>(`/analytics/insights?term=${term}`),
    placeholderData: keepPreviousData,
  });

  const errObj = query.error as ApiClientError | undefined;

  return (
    <div className="min-h-screen pb-16">
      <TopNav role="DESIGNER" />
      <main className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6">
        <PageHeader
          eyebrow="ANALYTICS"
          title="Timetable insights"
          description={
            term === 'this' ? 'Current term · all departments' : 'Last term · all departments'
          }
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

        <DataBoundary
          isLoading={query.isLoading}
          isFetching={query.isFetching}
          loadingLabel="Loading timetable analytics..."
          loadingFallback={
            <div className="space-y-6">
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <StatCardSkeleton />
                <StatCardSkeleton />
                <StatCardSkeleton />
                <StatCardSkeleton />
              </div>
              <div className="grid gap-6 lg:grid-cols-2">
                <ChartSkeleton />
                <ChartSkeleton />
              </div>
              <div className="grid gap-6 lg:grid-cols-2">
                <ChartSkeleton heightClass="h-64" />
                <CardSkeleton rows={4} />
              </div>
            </div>
          }
          error={query.isError ? (errObj ?? new Error('Failed to load analytics')) : null}
          data={query.data}
          onRetry={() => void query.refetch()}
          emptyFallback={null}
        >
          {(data) => {
            const facultyData = data.facultyWorkload.slice(0, 8).map((f) => ({
              name: f.name.length > 16 ? `${f.name.slice(0, 15)}…` : f.name,
              fullName: f.name,
              percent: f.percent,
            }));

            const roomData = data.roomUtilisation.slice(0, 8).map((r) => ({
              name: r.name.length > 12 ? `${r.name.slice(0, 11)}…` : r.name,
              fullName: r.name,
              percent: r.percent,
            }));

            const periodData = data.periodHeatmap.map((row, idx) => {
              const avg =
                row.length > 0
                  ? Math.round(row.reduce((sum, v) => sum + v, 0) / row.length)
                  : 0;
              return { period: `P${idx + 1}`, utilisation: avg };
            });

            return (
              <div className="space-y-6">
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  <Card>
                    <CardContent className="p-5">
                      <p className="mono-label text-zinc-400">EFFICIENCY</p>
                      <p className="mt-1.5 text-3xl font-semibold text-zinc-100">
                        {data.efficiencyPercent}%
                      </p>
                    </CardContent>
                  </Card>
                  <Card>
                    <CardContent className="p-5">
                      <p className="mono-label text-zinc-400">CONFLICTS</p>
                      <p className="mt-1.5 text-3xl font-semibold text-zinc-100">
                        {data.conflictsCount}
                      </p>
                    </CardContent>
                  </Card>
                  <Card>
                    <CardContent className="p-5">
                      <p className="mono-label text-zinc-400">UNALLOCATED SUBJECTS</p>
                      <p className="mt-1.5 text-3xl font-semibold text-zinc-100">
                        {data.unallocatedSubjectsCount}
                      </p>
                    </CardContent>
                  </Card>
                  <Card>
                    <CardContent className="p-5">
                      <p className="mono-label text-zinc-400">AVG FREE PERIODS</p>
                      <p className="mt-1.5 text-3xl font-semibold text-zinc-100">
                        {data.avgFreePeriods}
                      </p>
                    </CardContent>
                  </Card>
                </div>

                <div className="grid gap-6 lg:grid-cols-2">
                  <Card className="overflow-hidden">
                    <CardHeader
                      title="Faculty workload"
                      className="flex items-center justify-between"
                    >
                      <span className="font-mono text-[11px] text-zinc-400">% of max</span>
                    </CardHeader>
                    <CardContent className="h-72 pt-4">
                      {facultyData.length === 0 ? (
                        <div className="flex h-full items-center justify-center text-sm text-zinc-400">
                          No faculty workload data yet.
                        </div>
                      ) : (
                        <ResponsiveContainer width="100%" height="100%">
                          <BarChart
                            data={facultyData}
                            layout="vertical"
                            margin={{ top: 4, right: 16, left: 8, bottom: 4 }}
                          >
                            <CartesianGrid stroke="rgba(255,255,255,0.06)" horizontal={false} />
                            <XAxis
                              type="number"
                              domain={[0, 100]}
                              tick={{ fill: '#a1a1aa', fontSize: 11 }}
                              tickFormatter={(v) => `${v}%`}
                            />
                            <YAxis
                              type="category"
                              dataKey="name"
                              width={120}
                              tick={{ fill: '#e4e4e7', fontSize: 11 }}
                            />
                            <Tooltip
                              contentStyle={TOOLTIP_STYLE}
                              formatter={(val) => [`${val ?? 0}%`, 'Workload']}
                            />
                            <Bar dataKey="percent" fill="#facc15" radius={[0, 4, 4, 0]} />
                          </BarChart>
                        </ResponsiveContainer>
                      )}
                    </CardContent>
                  </Card>

                  <Card className="overflow-hidden">
                    <CardHeader
                      title="Room utilisation"
                      className="flex items-center justify-between"
                    >
                      <span className="font-mono text-[11px] text-zinc-400">% occupied</span>
                    </CardHeader>
                    <CardContent className="h-72 pt-4">
                      {roomData.length === 0 ? (
                        <div className="flex h-full items-center justify-center text-sm text-zinc-400">
                          No room utilisation data yet.
                        </div>
                      ) : (
                        <ResponsiveContainer width="100%" height="100%">
                          <BarChart
                            data={roomData}
                            margin={{ top: 8, right: 12, left: -12, bottom: 20 }}
                          >
                            <CartesianGrid stroke="rgba(255,255,255,0.06)" vertical={false} />
                            <XAxis
                              dataKey="name"
                              interval={0}
                              angle={-20}
                              textAnchor="end"
                              height={48}
                              tick={{ fill: '#a1a1aa', fontSize: 10 }}
                            />
                            <YAxis
                              domain={[0, 100]}
                              tick={{ fill: '#a1a1aa', fontSize: 11 }}
                              tickFormatter={(v) => `${v}%`}
                            />
                            <Tooltip
                              contentStyle={TOOLTIP_STYLE}
                              formatter={(val) => [`${val ?? 0}%`, 'Utilisation']}
                            />
                            <Bar dataKey="percent" fill="#38bdf8" radius={[4, 4, 0, 0]} />
                          </BarChart>
                        </ResponsiveContainer>
                      )}
                    </CardContent>
                  </Card>
                </div>

                <div className="grid gap-6 lg:grid-cols-2">
                  <Card className="overflow-hidden">
                    <CardHeader
                      title="Period utilisation"
                      className="flex items-center justify-between"
                    >
                      <span className="font-mono text-[11px] text-zinc-400">Avg by slot</span>
                    </CardHeader>
                    <CardContent className="h-64 pt-4">
                      {periodData.length === 0 ? (
                        <div className="flex h-full items-center justify-center text-sm text-zinc-400">
                          No period utilisation data yet.
                        </div>
                      ) : (
                        <ResponsiveContainer width="100%" height="100%">
                          <AreaChart
                            data={periodData}
                            margin={{ top: 8, right: 12, left: -12, bottom: 4 }}
                          >
                            <CartesianGrid stroke="rgba(255,255,255,0.06)" vertical={false} />
                            <XAxis dataKey="period" tick={{ fill: '#a1a1aa', fontSize: 11 }} />
                            <YAxis
                              domain={[0, 100]}
                              tick={{ fill: '#a1a1aa', fontSize: 11 }}
                              tickFormatter={(v) => `${v}%`}
                            />
                            <Tooltip
                              contentStyle={TOOLTIP_STYLE}
                              formatter={(val) => [`${val ?? 0}%`, 'Avg utilisation']}
                            />
                            <Area
                              type="monotone"
                              dataKey="utilisation"
                              stroke="#34d399"
                              fill="rgba(52, 211, 153, 0.2)"
                              strokeWidth={2}
                            />
                          </AreaChart>
                        </ResponsiveContainer>
                      )}
                    </CardContent>
                  </Card>

                  <Card>
                    <CardHeader title="Needs attention" />
                    <CardContent className="space-y-3 text-sm">
                      {data.needsAttention.length === 0 ? (
                        <p className="text-zinc-400">No items need attention.</p>
                      ) : (
                        data.needsAttention.map((item, i) => (
                          <div
                            key={i}
                            className="flex items-start gap-2.5 rounded-lg border border-white/10 bg-zinc-950/60 p-3"
                          >
                            {item.tone === 'warning' ? (
                              <AlertTriangle
                                className="mt-0.5 h-4 w-4 shrink-0 text-amber-400"
                                aria-hidden="true"
                              />
                            ) : (
                              <CheckCircle2
                                className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400"
                                aria-hidden="true"
                              />
                            )}
                            <span className="text-zinc-200">{item.message}</span>
                          </div>
                        ))
                      )}
                    </CardContent>
                  </Card>
                </div>
              </div>
            );
          }}
        </DataBoundary>
      </main>
    </div>
  );
}
