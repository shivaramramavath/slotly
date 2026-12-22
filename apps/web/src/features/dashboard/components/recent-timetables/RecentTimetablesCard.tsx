'use client';

import * as React from 'react';
import Link from 'next/link';
import { CalendarDays, Edit3, Eye, GitCompare } from 'lucide-react';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { StatusChip } from '@/components/ui/status-chip';
import { routes } from '@/config/routes';
import { formatRelativeDate } from '@/shared/lib/date';
import { CardSkeleton } from '@/shared/ui/skeletons';
import type { DashboardDto } from '../../api/dashboard.api';

export interface RecentTimetablesCardProps {
  timetables: NonNullable<DashboardDto['recentTimetables']>;
  loading: boolean;
}

export function RecentTimetablesCard({ timetables, loading }: RecentTimetablesCardProps) {
  if (loading) {
    return <CardSkeleton />;
  }

  return (
    <Card className="border-slotly-border bg-slotly-surface">
      <CardHeader className="flex flex-row items-center justify-between border-b border-slotly-border pb-4">
        <div>
          <span className="font-mono text-[10px] uppercase tracking-wider text-slotly-textSecondary">
            GENERATED VERSIONS
          </span>
          <h2 className="text-base font-semibold text-slotly-textPrimary">Recent timetables</h2>
        </div>
        <Link
          href={routes.projects()}
          className="text-xs font-medium text-slotly-textSecondary transition hover:text-slotly-textPrimary"
        >
          All projects →
        </Link>
      </CardHeader>

      <CardContent className="pt-4">
        {timetables.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-slotly-border bg-slotly-bg/50 py-6 text-center text-xs text-slotly-textSecondary">
            <CalendarDays className="mb-1.5 h-5 w-5 text-zinc-500" />
            <span>No timetable versions generated yet.</span>
          </div>
        ) : (
          <div className="space-y-2">
            {timetables.map((tt) => (
              <div
                key={tt._id}
                className="flex flex-col gap-2.5 rounded-lg border border-slotly-border bg-slotly-bg/60 p-3 text-xs sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0 space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="truncate font-medium text-slotly-textPrimary">
                      {tt.projectName} · {tt.label}
                    </span>
                    <StatusChip tone={tt.status === 'Published' ? 'success' : 'info'}>
                      {tt.status}
                    </StatusChip>
                  </div>
                  <div className="text-[11px] text-slotly-textSecondary">
                    {[tt.academicYear, tt.semester].filter(Boolean).join(' · ')}
                    {tt.createdAt ? ` · ${formatRelativeDate(tt.createdAt)}` : ''}
                    {tt.validationSummary
                      ? ` · ${tt.validationSummary.errors} err / ${tt.validationSummary.warnings} warn`
                      : ''}
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-1.5">
                  <Link
                    href={routes.project(tt.projectId).versions()}
                    className="inline-flex items-center gap-1 rounded-md border border-slotly-border bg-slotly-surface px-2 py-1 text-[11px] text-zinc-200 hover:border-white/25"
                  >
                    <Eye className="h-3 w-3" />
                    View
                  </Link>
                  <Link
                    href={routes.project(tt.projectId).compare()}
                    className="inline-flex items-center gap-1 rounded-md border border-slotly-border bg-slotly-surface px-2 py-1 text-[11px] text-zinc-200 hover:border-white/25"
                  >
                    <GitCompare className="h-3 w-3" />
                    Compare
                  </Link>
                  <Link
                    href={routes.project(tt.projectId).edit()}
                    className="inline-flex items-center gap-1 rounded-md border border-slotly-border bg-slotly-surface px-2 py-1 text-[11px] text-zinc-200 hover:border-white/25"
                  >
                    <Edit3 className="h-3 w-3" />
                    Edit
                  </Link>
                </div>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
