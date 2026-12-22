'use client';

import * as React from 'react';
import Link from 'next/link';
import { ArrowRight, Building2, Clock, Sparkles, Upload } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { routes } from '@/config/routes';
import { formatRelativeDate } from '@/shared/lib/date';
import type { DashboardDto } from '../../api/dashboard.api';

function getGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

export interface DashboardHeaderProps {
  firstName: string;
  institutionName: string;
  currentProject: DashboardDto['currentProject'];
}

export function DashboardHeader({
  firstName,
  institutionName,
  currentProject,
}: DashboardHeaderProps) {
  const readiness = currentProject?.readinessPercent ?? 0;

  return (
    <section
      aria-label="Dashboard header"
      className="flex flex-col gap-4 border-b border-slotly-border pb-6 lg:flex-row lg:items-end lg:justify-between"
    >
      <div className="space-y-2">
        <div className="flex flex-wrap items-center gap-2 text-xs text-slotly-textSecondary">
          <span className="font-mono text-[11px] uppercase tracking-wider text-slotly-textSecondary">
            DASHBOARD
          </span>
          {institutionName ? (
            <>
              <span className="text-zinc-700">/</span>
              <span className="inline-flex items-center gap-1 text-zinc-300">
                <Building2 className="h-3.5 w-3.5 text-slotly-textSecondary" />
                {institutionName}
              </span>
            </>
          ) : null}
          {currentProject?.updatedAt ? (
            <>
              <span className="text-zinc-700">·</span>
              <span className="inline-flex items-center gap-1 text-slotly-textSecondary">
                <Clock className="h-3 w-3" />
                Updated {formatRelativeDate(currentProject.updatedAt)}
              </span>
            </>
          ) : null}
        </div>

        <h1 className="text-2xl font-semibold tracking-tight text-slotly-textPrimary sm:text-3xl">
          {getGreeting()}
          {firstName ? `, ${firstName}` : ''}.
        </h1>

        <p className="text-sm text-slotly-textSecondary">
          {currentProject ? (
            <>
              <span className="font-medium text-zinc-200">{currentProject.name}</span> is{' '}
              <span className="inline-flex items-center gap-1 font-mono font-semibold text-slotly-textPrimary">
                <Sparkles className="h-3.5 w-3.5 text-slotly-yellow" />
                {readiness}%
              </span>{' '}
              ready to generate.
            </>
          ) : (
            'Overview of your institution setup, timetable projects, and scheduling health.'
          )}
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2.5">
        <Link href={routes.resourceImport()}>
          <Button variant="secondary" className="border-slotly-border bg-slotly-surface hover:bg-slotly-elevated">
            <Upload className="h-3.5 w-3.5" />
            Import resources
          </Button>
        </Link>
        <Link href={routes.projectNew()}>
          <Button variant="primary" className="bg-slotly-yellow text-black hover:bg-slotly-yellowHover">
            New project
            <ArrowRight className="h-3.5 w-3.5" />
          </Button>
        </Link>
      </div>
    </section>
  );
}
