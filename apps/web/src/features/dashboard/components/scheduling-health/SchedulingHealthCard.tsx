'use client';

import * as React from 'react';
import Link from 'next/link';
import { AlertCircle, AlertTriangle, CheckCircle2, Info, Sparkles } from 'lucide-react';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { cn } from '@/shared/lib/cn';
import { CardSkeleton } from '@/shared/ui/skeletons';
import type { DashboardDto } from '../../api/dashboard.api';

export interface SchedulingHealthCardProps {
  issues: NonNullable<DashboardDto['schedulingHealth']>;
  facultyWorkload: DashboardDto['facultyWorkload'];
  loading: boolean;
}

export function SchedulingHealthCard({
  issues,
  facultyWorkload,
  loading,
}: SchedulingHealthCardProps) {
  if (loading) {
    return <CardSkeleton />;
  }

  const highLoadCount = facultyWorkload.filter((f) => f.percent >= 85).length;
  const insightMessage =
    highLoadCount > 0
      ? `${highLoadCount} faculty member(s) have high weekly workloads. Consider redistributing assignments.`
      : issues.length > 0
        ? `Resolve ${issues[0]!.title.toLowerCase()} to improve timetable generation readiness.`
        : 'All tracked resource pools and workload thresholds look balanced for generation.';

  return (
    <Card className="border-slotly-border bg-slotly-surface">
      <CardHeader className="flex flex-row items-center justify-between border-b border-slotly-border pb-4">
        <div>
          <span className="font-mono text-[10px] uppercase tracking-wider text-slotly-textSecondary">
            DIAGNOSTICS & AI INSIGHTS
          </span>
          <h2 className="text-base font-semibold text-slotly-textPrimary">Scheduling health</h2>
        </div>
        <span
          className={cn(
            'rounded-full border px-2 py-0.5 font-mono text-[11px]',
            issues.some((i) => i.severity === 'critical')
              ? 'border-red-500/30 bg-red-500/10 text-slotly-error'
              : issues.length > 0
                ? 'border-amber-500/30 bg-amber-500/10 text-slotly-warning'
                : 'border-emerald-500/30 bg-emerald-500/10 text-slotly-success',
          )}
        >
          {issues.length === 0 ? 'Healthy' : `${issues.length} item(s)`}
        </span>
      </CardHeader>

      <CardContent className="space-y-3 pt-4">
        <div className="flex items-start gap-2.5 rounded-lg border border-slotly-border bg-slotly-bg p-3 text-xs">
          <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-slotly-yellow" />
          <div className="space-y-0.5">
            <div className="font-mono text-[10px] uppercase tracking-wider text-slotly-textSecondary">
              AI INSIGHT
            </div>
            <p className="text-zinc-200">{insightMessage}</p>
          </div>
        </div>

        {issues.length === 0 ? (
          <div className="flex items-center gap-2 rounded-lg border border-emerald-500/20 bg-emerald-500/[0.04] px-3 py-3 text-xs text-emerald-200">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-slotly-success" />
            <span>No blocking configuration or capacity issues detected.</span>
          </div>
        ) : (
          <div className="space-y-2">
            {issues.map((issue) => (
              <Link
                key={issue.id}
                href={issue.href}
                className="flex items-start justify-between gap-2 rounded-lg border border-slotly-border bg-slotly-bg/60 px-3 py-2.5 text-xs transition hover:border-white/25 hover:bg-slotly-elevated"
              >
                <div className="flex items-start gap-2">
                  {issue.severity === 'critical' ? (
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-slotly-error" />
                  ) : issue.severity === 'warning' ? (
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-slotly-warning" />
                  ) : (
                    <Info className="mt-0.5 h-4 w-4 shrink-0 text-sky-400" />
                  )}
                  <div>
                    <div className="font-medium text-slotly-textPrimary">{issue.title}</div>
                    <div className="mt-0.5 text-[11px] text-slotly-textSecondary">
                      {issue.detail}
                    </div>
                  </div>
                </div>
                <span className="shrink-0 font-mono text-[10px] uppercase text-slotly-textSecondary">
                  Fix →
                </span>
              </Link>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
