'use client';

import * as React from 'react';
import Link from 'next/link';
import { ArrowRight, Calendar, FolderKanban, Play, Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { ProgressBar } from '@/components/ui/progress-bar';
import { StatusChip } from '@/components/ui/status-chip';
import { WorkflowBar, type WorkflowStage } from '@/components/ui/workflow-bar';
import { routes } from '@/config/routes';
import { formatRelativeDate } from '@/shared/lib/date';
import { CardSkeleton } from '@/shared/ui/skeletons';
import type { DashboardDto } from '../../api/dashboard.api';

function stageForProjectStatus(status: string | undefined): WorkflowStage {
  switch (status) {
    case 'PUBLISHED':
      return 'Publish';
    case 'READY_TO_PUBLISH':
      return 'Compare';
    case 'IN_PROGRESS':
      return 'Generate';
    default:
      return 'Blueprint';
  }
}

function formatProjectStatus(status: string): string {
  return status
    .toLowerCase()
    .split('_')
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
}

export interface ProjectOverviewCardProps {
  project: DashboardDto['currentProject'];
  institutionName: string;
  loading: boolean;
}

export function ProjectOverviewCard({
  project,
  institutionName,
  loading,
}: ProjectOverviewCardProps) {
  if (loading) {
    return <CardSkeleton />;
  }

  const stage = stageForProjectStatus(project?.status);
  const canGenerate = (project?.readinessPercent ?? 0) >= 80 || project?.status === 'READY_TO_PUBLISH';
  const nextRecommendation = !project
    ? 'Create your first timetable project to begin building a Blueprint.'
    : project.readinessPercent < 100
      ? 'Open the Blueprint canvas to resolve remaining assignments and validate.'
      : project.status === 'READY_TO_PUBLISH'
        ? 'All checks pass — generate timetable candidates or publish directly.'
        : 'Continue refining or publish your latest timetable version.';

  return (
    <Card className="border-slotly-border bg-slotly-surface">
      <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3 border-b border-slotly-border pb-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <span className="font-mono text-[10px] uppercase tracking-wider text-slotly-textSecondary">
              ACTIVE PROJECT
            </span>
            {project?.academicYear || project?.semester ? (
              <span className="inline-flex items-center gap-1 rounded border border-slotly-border bg-slotly-bg px-1.5 py-0.5 font-mono text-[10px] text-slotly-textSecondary">
                <Calendar className="h-2.5 w-2.5" />
                {[project.academicYear, project.semester ?? project.term].filter(Boolean).join(' · ')}
              </span>
            ) : null}
          </div>
          <h2 className="text-lg font-semibold text-slotly-textPrimary">
            {project ? project.name : 'No active timetable project'}
          </h2>
          {project ? (
            <p className="text-xs text-slotly-textSecondary">
              {institutionName || 'Institution'}
              {project.updatedAt ? ` · Modified ${formatRelativeDate(project.updatedAt)}` : ''}
            </p>
          ) : null}
        </div>
        {project ? (
          <StatusChip
            tone={project.status === 'READY_TO_PUBLISH' || project.status === 'PUBLISHED' ? 'success' : 'info'}
          >
            {formatProjectStatus(project.status)}
          </StatusChip>
        ) : null}
      </CardHeader>

      <CardContent className="space-y-4 pt-5">
        {project ? (
          <>
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="text-slotly-textSecondary">Overall readiness</span>
                <span className="font-mono font-semibold text-slotly-textPrimary">
                  {project.readinessPercent}%
                </span>
              </div>
              <ProgressBar value={project.readinessPercent} />
            </div>

            <WorkflowBar currentStage={stage} />

            <div className="flex items-start gap-2 rounded-lg border border-slotly-border bg-slotly-bg px-3 py-2.5 text-xs text-slotly-textSecondary">
              <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slotly-yellow" />
              <span>
                <strong className="font-medium text-zinc-200">Next step:</strong> {nextRecommendation}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <Link href={routes.project(project._id).canvas()}>
                <Button variant="primary" className="bg-slotly-yellow text-black hover:bg-slotly-yellowHover">
                  Open blueprint
                  <ArrowRight className="h-3.5 w-3.5" />
                </Button>
              </Link>
              <Link href={routes.project(project._id).generate()}>
                <Button variant="secondary" disabled={!canGenerate && project.status === 'DRAFT'}>
                  <Play className="h-3.5 w-3.5" />
                  Generate timetable
                </Button>
              </Link>
              <Link href={routes.project(project._id).edit()}>
                <Button variant="ghost">Continue editing</Button>
              </Link>
            </div>
          </>
        ) : (
          <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slotly-border bg-slotly-bg/60 py-8 text-center">
            <FolderKanban className="h-7 w-7 text-slotly-textSecondary" />
            <p className="mt-2 text-sm font-medium text-slotly-textPrimary">
              Start your first timetable project
            </p>
            <p className="mt-1 max-w-sm text-xs text-slotly-textSecondary">
              Create a project to configure your Blueprint, assign faculty and rooms, and generate schedules.
            </p>
            <Link href={routes.projectNew()} className="mt-4">
              <Button variant="primary" className="bg-slotly-yellow text-black hover:bg-slotly-yellowHover">
                Create project
              </Button>
            </Link>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
