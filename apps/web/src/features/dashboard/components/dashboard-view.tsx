'use client';

import Link from 'next/link';
import { CheckCircle2, Circle, Clock, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { PageHeader } from '@/components/ui/page-header';
import { ProgressBar } from '@/components/ui/progress-bar';
import { StatusChip } from '@/components/ui/status-chip';
import { TopNav } from '@/components/ui/top-nav';
import { WorkflowBar, type WorkflowStage } from '@/components/ui/workflow-bar';
import { routes } from '@/config/routes';
import { cn } from '@/lib/cn';
import { formatRelativeDate } from '@/shared/lib/date';
import { CardSkeleton, StatCardSkeleton } from '@/shared/ui/skeletons';
import { useDashboard } from '../hooks/use-dashboard';

function getGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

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

export function DashboardView() {
  const {
    me,
    progress,
    dash,
    activeRuns,
    isSummaryLoading,
    isWizardLoading,
    cancelRun,
  } = useDashboard();

  const activeInst = me?.memberships.find((m) => m.institutionId === me.activeInstitutionId);
  const firstName = me?.user.fullName ? me.user.fullName.split(' ')[0] : '';

  const checklist = [
    {
      label: 'Institution profile',
      done: progress?.profile === 'DONE',
      inProgress: progress?.profile === 'IN_PROGRESS',
    },
    {
      label: 'Academic structure',
      done: progress?.structure === 'DONE' || (dash?.counts.sections ?? 0) > 0,
      inProgress: progress?.structure === 'IN_PROGRESS',
    },
    {
      label: 'Faculty, subjects, rooms',
      done:
        progress?.resources === 'DONE' ||
        ((dash?.counts.faculty ?? 0) > 0 &&
          (dash?.counts.subjects ?? 0) > 0 &&
          (dash?.counts.rooms ?? 0) > 0),
      inProgress: progress?.resources === 'IN_PROGRESS',
    },
    {
      label: 'First project',
      done: progress?.firstProject === 'DONE' || Boolean(dash?.currentProject),
      inProgress: progress?.firstProject === 'IN_PROGRESS',
    },
  ];

  const doneCount = checklist.filter((c) => c.done).length;
  const setupPercent = Math.round((doneCount / checklist.length) * 100);

  const statCards = [
    { label: 'FACULTY', value: dash?.counts.faculty ?? 0, href: '/resources' },
    { label: 'SUBJECTS', value: dash?.counts.subjects ?? 0, href: '/resources' },
    { label: 'ROOMS', value: dash?.counts.rooms ?? 0, href: '/resources' },
    { label: 'SECTIONS', value: dash?.counts.sections ?? 0, href: '/setup/structure' },
  ];

  return (
    <div className="min-h-screen pb-16">
      <TopNav
        role={me?.activeRole ?? 'DESIGNER'}
        userName={me?.user.fullName ?? ''}
        institutionName={activeInst?.institutionName ?? ''}
      />
      <main className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6">
        <PageHeader
          eyebrow="DASHBOARD"
          title={`${getGreeting()}${firstName ? `, ${firstName}` : ''}.`}
          description={
            dash?.currentProject
              ? `${dash.currentProject.name} is ${dash.currentProject.readinessPercent}% ready to generate.`
              : 'Overview of your institution setup, timetable projects, and people.'
          }
          actions={
            <div className="flex items-center gap-2">
              <Link href={routes.resourceImport()}>
                <Button variant="secondary">Import resources</Button>
              </Link>
              <Link href={routes.projectNew()}>
                <Button variant="primary">New project →</Button>
              </Link>
            </div>
          }
        />

        {activeRuns.map((r) => {
          const currentStage =
            r.stages?.find((s) => s.status === 'RUNNING')?.name ??
            (r.status === 'Queued' ? 'Waiting for worker' : 'Running in the background');
          return (
            <div
              key={r._id}
              className="space-y-2.5 rounded-xl border border-sky-500/30 bg-sky-500/10 p-4 text-sm"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 text-sky-200">
                  <Loader2 className="h-4 w-4 animate-spin text-sky-300" aria-hidden="true" />
                  <span className="font-medium">Generating {r.projectName}</span>
                  <span className="font-mono text-xs text-sky-300">
                    {r.overallProgress}% · {currentStage}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <Link href={routes.project(r.projectId).generateRun(r._id)}>
                    <Button size="sm" variant="secondary">
                      View progress
                    </Button>
                  </Link>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => void cancelRun(r.projectId, r._id)}
                  >
                    Cancel
                  </Button>
                </div>
              </div>
              <ProgressBar value={r.overallProgress} />
            </div>
          );
        })}

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {isSummaryLoading
            ? [1, 2, 3, 4].map((i) => <StatCardSkeleton key={i} />)
            : statCards.map((s) => (
                <Link key={s.label} href={s.href} className="group block">
                  <Card className="transition-colors group-hover:border-white/25">
                    <CardContent className="p-5">
                      <p className="mono-label text-zinc-400">{s.label}</p>
                      <p className="mt-1.5 text-3xl font-semibold tracking-tight text-zinc-100">
                        {s.value}
                      </p>
                    </CardContent>
                  </Card>
                </Link>
              ))}
        </div>

        <div className="grid gap-6 lg:grid-cols-[1.45fr_1fr]">
          {isSummaryLoading ? (
            <CardSkeleton rows={4} />
          ) : (
            <Card>
            <CardContent className="flex h-full flex-col justify-between space-y-5 p-6">
              <div className="space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="mono-label text-zinc-400">CONTINUE</p>
                    <h2 className="mt-0.5 text-xl font-semibold text-zinc-100">
                      {dash?.currentProject?.name ?? 'Create your first project'}
                    </h2>
                  </div>
                  {dash?.currentProject ? (
                    <StatusChip
                      tone={dash.currentProject.status === 'PUBLISHED' ? 'success' : 'info'}
                      icon={dash.currentProject.status === 'PUBLISHED' ? 'check' : 'dot'}
                      label={formatProjectStatus(dash.currentProject.status)}
                    />
                  ) : null}
                </div>

                <WorkflowBar currentStage={stageForProjectStatus(dash?.currentProject?.status)} />
              </div>

              {dash?.currentProject ? (
                <div className="flex flex-wrap gap-2.5 pt-1">
                  <Link href={routes.project(dash.currentProject._id).blueprint()}>
                    <Button variant="primary">Open blueprint</Button>
                  </Link>
                  <Link href={routes.project(dash.currentProject._id).generate()}>
                    <Button variant="secondary">Generate timetable</Button>
                  </Link>
                </div>
              ) : (
                <Link href={routes.projectNew()}>
                  <Button variant="primary">Create project</Button>
                </Link>
              )}
            </CardContent>
          </Card>
          )}

          {isWizardLoading ? (
            <CardSkeleton rows={5} />
          ) : (
          <Card>
            <CardHeader
              title="Setup checklist"
              className="flex items-center justify-between"
            >
              <span className="font-mono text-xs text-zinc-400">
                {doneCount} of {checklist.length} done
              </span>
            </CardHeader>
            <CardContent className="space-y-3.5 text-xs">
              <ProgressBar value={setupPercent} />
              <div className="space-y-2.5 pt-1">
                {checklist.map((item) => (
                  <div key={item.label} className="flex items-center justify-between gap-2">
                    <span
                      className={cn(
                        'inline-flex items-center gap-2',
                        item.done ? 'text-emerald-300' : 'text-zinc-300',
                      )}
                    >
                      {item.done ? (
                        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
                      ) : item.inProgress ? (
                        <Clock className="h-3.5 w-3.5 text-slotly-yellow" aria-hidden="true" />
                      ) : (
                        <Circle className="h-3.5 w-3.5 text-zinc-500" aria-hidden="true" />
                      )}
                      <span>{item.label}</span>
                    </span>
                    <StatusChip
                      tone={item.done ? 'success' : item.inProgress ? 'info' : 'neutral'}
                      icon={item.done ? 'check' : item.inProgress ? 'dot' : 'hollow'}
                      label={item.done ? 'Done' : item.inProgress ? 'In progress' : 'Pending'}
                    />
                  </div>
                ))}
              </div>
              <Link href={routes.setup()} className="block pt-1">
                <Button variant="secondary" className="w-full">
                  {doneCount < checklist.length ? 'Continue setup wizard' : 'Review setup wizard'}
                </Button>
              </Link>
            </CardContent>
          </Card>
          )}
        </div>

        <div className="grid gap-6 lg:grid-cols-2">
          {isSummaryLoading ? (
            <>
              <CardSkeleton rows={4} />
              <CardSkeleton rows={4} />
            </>
          ) : (
            <>
          <Card>
            <CardHeader title="Recent activity" />
            <CardContent className="space-y-3 text-xs">
              {(dash?.recentActivity ?? []).map((a) => (
                <div
                  key={a.id}
                  className="flex items-center justify-between gap-2 border-b border-white/5 pb-2.5 last:border-none last:pb-0"
                >
                  <span className="text-zinc-200">
                    {a.action.replace(/_/g, ' ')} · <span className="text-zinc-400">{a.targetType}</span>
                  </span>
                  <span className="shrink-0 font-mono text-zinc-400">
                    {formatRelativeDate(a.createdAt)}
                  </span>
                </div>
              ))}
              {(dash?.recentActivity.length ?? 0) === 0 ? (
                <p className="text-zinc-400">No recent audit activity.</p>
              ) : null}
            </CardContent>
          </Card>

          <Card>
            <CardHeader
              title="Faculty workload"
              className="flex items-center justify-between"
            >
              <span className="font-mono text-[11px] text-zinc-400">Periods / wk</span>
            </CardHeader>
            <CardContent className="space-y-3 text-xs">
              {(dash?.facultyWorkload ?? []).map((f) => (
                <Link
                  key={f.id}
                  href={`/resources/faculty/${f.id}`}
                  className="grid grid-cols-[130px_1fr_52px] items-center gap-3 rounded-md py-0.5 hover:bg-white/[0.03]"
                >
                  <span className="truncate text-zinc-200">{f.name}</span>
                  <div className="h-2 overflow-hidden rounded-full bg-zinc-800">
                    <div
                      className={cn(
                        'h-2 rounded-full transition-[width] duration-300',
                        f.percent >= 85
                          ? 'bg-amber-400'
                          : f.percent > 0
                            ? 'bg-emerald-400'
                            : 'bg-zinc-700',
                      )}
                      style={{ width: `${Math.min(100, f.percent)}%` }}
                    />
                  </div>
                  <span className="font-mono text-right text-zinc-300">
                    {f.load}/{f.max}
                  </span>
                </Link>
              ))}
              {(dash?.facultyWorkload.length ?? 0) === 0 ? (
                <p className="text-zinc-400">No scheduled faculty workload yet.</p>
              ) : null}
            </CardContent>
          </Card>
            </>
          )}
        </div>
      </main>
    </div>
  );
}
