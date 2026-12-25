'use client';

import * as React from 'react';
import Link from 'next/link';
import type { SetupProgress } from '@slotly/contracts';
import { CheckCircle2, ChevronRight, Circle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { ProgressBar } from '@/components/ui/progress-bar';
import { routes } from '@/config/routes';
import { cn } from '@/shared/lib/cn';
import { CardSkeleton } from '@/shared/ui/skeletons';
import type { DashboardDto } from '../../api/dashboard.api';

export interface SetupChecklistCardProps {
  progress: SetupProgress | null;
  dash: DashboardDto | null;
  loading: boolean;
}

export function SetupChecklistCard({ progress, dash, loading }: SetupChecklistCardProps) {
  if (loading) {
    return <CardSkeleton />;
  }

  const items = [
    {
      id: 'profile',
      label: 'Institution profile',
      description: 'Identity, contact, and academic calendar',
      done: progress?.profile === 'DONE',
      inProgress: progress?.profile === 'IN_PROGRESS',
      href: routes.setup(),
    },
    {
      id: 'structure',
      label: 'Academic structure',
      description: 'Hierarchy levels, working days, and periods',
      done: progress?.structure === 'DONE' || (dash?.counts.sections ?? 0) > 0,
      inProgress: progress?.structure === 'IN_PROGRESS',
      href: routes.setupStructure(),
    },
    {
      id: 'resources',
      label: 'Faculty, subjects & rooms',
      description: 'Teaching staff, courses, and classrooms',
      done:
        progress?.resources === 'DONE' ||
        ((dash?.counts.faculty ?? 0) > 0 &&
          (dash?.counts.subjects ?? 0) > 0 &&
          (dash?.counts.rooms ?? 0) > 0),
      inProgress: progress?.resources === 'IN_PROGRESS',
      href: routes.resources(),
    },
    {
      id: 'project',
      label: 'First project',
      description: 'Create and validate a timetable Blueprint',
      done: progress?.firstProject === 'DONE' || Boolean(dash?.currentProject),
      inProgress: progress?.firstProject === 'IN_PROGRESS',
      href: dash?.currentProject ? routes.project(dash.currentProject._id).canvas() : routes.projectNew(),
    },
  ];

  const doneCount = items.filter((i) => i.done).length;
  const setupPercent = Math.round((doneCount / items.length) * 100);

  return (
    <Card className="border-slotly-border bg-slotly-surface">
      <CardHeader className="flex flex-row items-center justify-between border-b border-slotly-border pb-4">
        <div>
          <span className="font-mono text-[10px] uppercase tracking-wider text-slotly-textSecondary">
            ONBOARDING
          </span>
          <h2 className="text-base font-semibold text-slotly-textPrimary">Setup checklist</h2>
        </div>
        <span className="rounded-full border border-slotly-border bg-slotly-bg px-2.5 py-0.5 font-mono text-xs font-medium text-slotly-textPrimary">
          {doneCount}/{items.length} · {setupPercent}%
        </span>
      </CardHeader>

      <CardContent className="space-y-3 pt-4">
        <ProgressBar value={setupPercent} />

        <div className="space-y-1.5">
          {items.map((item) => (
            <Link
              key={item.id}
              href={item.href}
              className={cn(
                'group flex items-center justify-between gap-3 rounded-lg border px-3 py-2.5 transition-colors',
                item.done
                  ? 'border-emerald-500/20 bg-emerald-500/[0.04] hover:border-emerald-500/35'
                  : 'border-slotly-border bg-slotly-bg/60 hover:border-white/20 hover:bg-slotly-elevated',
              )}
            >
              <div className="flex min-w-0 items-start gap-2.5">
                {item.done ? (
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-slotly-success" />
                ) : (
                  <Circle
                    className={cn(
                      'mt-0.5 h-4 w-4 shrink-0',
                      item.inProgress ? 'text-slotly-warning' : 'text-zinc-600',
                    )}
                  />
                )}
                <div className="min-w-0">
                  <div
                    className={cn(
                      'truncate text-xs font-medium',
                      item.done ? 'text-slotly-textPrimary' : 'text-zinc-200',
                    )}
                  >
                    {item.label}
                  </div>
                  <div className="truncate text-[11px] text-slotly-textSecondary">
                    {item.description}
                  </div>
                </div>
              </div>
              <ChevronRight className="h-3.5 w-3.5 shrink-0 text-zinc-500 transition-transform group-hover:translate-x-0.5 group-hover:text-zinc-300" />
            </Link>
          ))}
        </div>

        <Link href={routes.setup()} className="block pt-1">
          <Button variant="secondary" className="w-full">
            {setupPercent === 100 ? 'Review setup wizard' : 'Open setup wizard'}
          </Button>
        </Link>
      </CardContent>
    </Card>
  );
}
