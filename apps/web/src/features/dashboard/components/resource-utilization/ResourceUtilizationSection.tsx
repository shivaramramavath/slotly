'use client';

import * as React from 'react';
import Link from 'next/link';
import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { routes } from '@/config/routes';
import { cn } from '@/shared/lib/cn';
import { CardSkeleton } from '@/shared/ui/skeletons';
import type { DashboardDto } from '../../api/dashboard.api';

type ResourceTab = 'faculty' | 'rooms' | 'subjects';

export interface ResourceUtilizationSectionProps {
  facultyWorkload: DashboardDto['facultyWorkload'];
  roomUtilisation: NonNullable<DashboardDto['roomUtilisation']>;
  subjectDistribution?: DashboardDto['subjectDistribution'];
  loading: boolean;
}

export function ResourceUtilizationSection({
  facultyWorkload,
  roomUtilisation,
  subjectDistribution,
  loading,
}: ResourceUtilizationSectionProps) {
  const [tab, setTab] = React.useState<ResourceTab>('faculty');

  if (loading) {
    return <CardSkeleton />;
  }

  return (
    <Card className="border-slotly-border bg-slotly-surface">
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3 border-b border-slotly-border pb-4">
        <div>
          <span className="font-mono text-[10px] uppercase tracking-wider text-slotly-textSecondary">
            UTILIZATION & DISTRIBUTION
          </span>
          <h2 className="text-base font-semibold text-slotly-textPrimary">Resource utilization</h2>
        </div>

        <div role="tablist" aria-label="Resource utilization views" className="flex gap-1">
          {(
            [
              { id: 'faculty', label: 'Faculty' },
              { id: 'rooms', label: 'Rooms' },
              { id: 'subjects', label: 'Subjects' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={tab === t.id}
              onClick={() => setTab(t.id)}
              className={cn(
                'rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors',
                tab === t.id
                  ? 'border-white/25 bg-slotly-elevated text-slotly-textPrimary'
                  : 'border-slotly-border bg-slotly-bg text-slotly-textSecondary hover:text-slotly-textPrimary',
              )}
            >
              {t.label}
            </button>
          ))}
        </div>
      </CardHeader>

      <CardContent className="pt-4">
        {tab === 'faculty' && (
          <div className="space-y-3">
            {facultyWorkload.length === 0 ? (
              <p className="py-6 text-center text-xs text-slotly-textSecondary">
                No faculty workload data yet.{' '}
                <Link href={routes.resources()} className="text-slotly-textPrimary underline">
                  Add faculty
                </Link>
              </p>
            ) : (
              facultyWorkload.map((f) => {
                const statusTone =
                  f.percent >= 90
                    ? 'bg-slotly-error'
                    : f.percent >= 75
                      ? 'bg-slotly-warning'
                      : 'bg-slotly-success';
                return (
                  <div key={f.id} className="space-y-1.5">
                    <div className="flex items-center justify-between gap-3 text-xs">
                      <span className="truncate font-medium text-zinc-200">{f.name}</span>
                      <span className="shrink-0 font-mono text-[11px] text-slotly-textSecondary">
                        {f.load}/{f.max} periods · {f.percent}%
                      </span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-zinc-800">
                      <div
                        className={cn('h-full rounded-full transition-all', statusTone)}
                        style={{ width: `${Math.min(100, f.percent)}%` }}
                      />
                    </div>
                  </div>
                );
              })
            )}
          </div>
        )}

        {tab === 'rooms' && (
          <div className="space-y-3">
            {roomUtilisation.length === 0 ? (
              <p className="py-6 text-center text-xs text-slotly-textSecondary">
                No rooms configured yet.{' '}
                <Link href={routes.resources()} className="text-slotly-textPrimary underline">
                  Add rooms
                </Link>
              </p>
            ) : (
              roomUtilisation.map((r) => (
                <div
                  key={r.id}
                  className="flex items-center justify-between gap-3 rounded-lg border border-slotly-border bg-slotly-bg/60 px-3 py-2 text-xs"
                >
                  <div className="min-w-0">
                    <div className="truncate font-medium text-zinc-200">
                      {r.number ? `${r.number} · ${r.name}` : r.name}
                    </div>
                    <div className="text-[11px] text-slotly-textSecondary">
                      {r.type.replace(/_/g, ' ')} · Cap {r.capacity}
                    </div>
                  </div>
                  <div className="shrink-0 text-right">
                    <div className="font-mono text-xs font-medium text-slotly-textPrimary">
                      {r.percent}%
                    </div>
                    <div className="font-mono text-[10px] text-slotly-textSecondary">
                      {r.used} periods
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {tab === 'subjects' && (
          <div className="space-y-4">
            <div className="grid grid-cols-3 gap-2">
              <div className="rounded-lg border border-slotly-border bg-slotly-bg p-2.5">
                <div className="font-mono text-[10px] uppercase text-slotly-textSecondary">Theory</div>
                <div className="mt-1 text-lg font-semibold text-slotly-textPrimary">
                  {subjectDistribution?.theoryCount ?? 0}
                </div>
              </div>
              <div className="rounded-lg border border-slotly-border bg-slotly-bg p-2.5">
                <div className="font-mono text-[10px] uppercase text-slotly-textSecondary">Lab</div>
                <div className="mt-1 text-lg font-semibold text-slotly-textPrimary">
                  {subjectDistribution?.labCount ?? 0}
                </div>
              </div>
              <div className="rounded-lg border border-slotly-border bg-slotly-bg p-2.5">
                <div className="font-mono text-[10px] uppercase text-slotly-textSecondary">
                  Weekly hrs
                </div>
                <div className="mt-1 text-lg font-semibold text-slotly-textPrimary">
                  {subjectDistribution?.totalWeeklyHours ?? 0}
                </div>
              </div>
            </div>

            {subjectDistribution && subjectDistribution.byDepartment.length > 0 ? (
              <div className="h-40 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={subjectDistribution.byDepartment}>
                    <XAxis
                      dataKey="department"
                      stroke="#92949C"
                      fontSize={11}
                      tickLine={false}
                      axisLine={false}
                    />
                    <YAxis
                      stroke="#92949C"
                      fontSize={11}
                      tickLine={false}
                      axisLine={false}
                      width={28}
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#17181B',
                        borderColor: '#27282C',
                        borderRadius: '8px',
                        fontSize: '12px',
                        color: '#F5F5F5',
                      }}
                    />
                    <Bar dataKey="count" name="Subjects" fill="#FFD21F" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <p className="py-4 text-center text-xs text-slotly-textSecondary">
                No subjects added yet.
              </p>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
