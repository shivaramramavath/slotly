'use client';

import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { PageHeader } from '@/components/ui/page-header';
import { ProgressBar } from '@/components/ui/progress-bar';
import { StatusChip } from '@/components/ui/status-chip';
import { TopNav } from '@/components/ui/top-nav';
import { WorkflowBar } from '@/components/ui/workflow-bar';
import { routes } from '@/config/routes';
import { useDashboard } from '../hooks/use-dashboard';

export function DashboardView() {
  const { me, progress, dash, activeRuns, cancelRun } = useDashboard();

  const activeInst = me?.memberships.find((m) => m.institutionId === me.activeInstitutionId);
  const doneCount = progress
    ? [progress.profile, progress.structure, progress.resources, progress.firstProject].filter(
        (s) => s === 'DONE',
      ).length
    : 0;
  const setupIncomplete = progress && !progress.completedAt && doneCount < 4;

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
          title={`Good morning${me?.user.fullName ? `, ${me.user.fullName.split(' ')[0]}` : ''}.`}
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

        {activeRuns.map((r) => (
          <div
            key={r._id}
            className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-sky-500/30 bg-sky-500/10 px-4 py-3 text-sm"
          >
            <span className="text-sky-200">
              ● Generating {r.projectName} · {r.overallProgress}% · Running in the background
            </span>
            <div className="flex items-center gap-2">
              <Link href={routes.project(r.projectId).generateRun(r._id)}>
                <Button variant="secondary">View progress</Button>
              </Link>
              <Button variant="secondary" onClick={() => void cancelRun(r.projectId, r._id)}>
                Cancel
              </Button>
            </div>
          </div>
        ))}

        <div className="grid gap-4 sm:grid-cols-4">
          <Card>
            <CardContent className="p-4">
              <p className="mono-label text-zinc-500">FACULTY</p>
              <p className="mt-1 text-3xl font-semibold text-zinc-100">
                {dash?.counts.faculty ?? 0}
              </p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <p className="mono-label text-zinc-500">SUBJECTS</p>
              <p className="mt-1 text-3xl font-semibold text-zinc-100">
                {dash?.counts.subjects ?? 0}
              </p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <p className="mono-label text-zinc-500">ROOMS</p>
              <p className="mt-1 text-3xl font-semibold text-zinc-100">
                {dash?.counts.rooms ?? 0}
              </p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <p className="mono-label text-zinc-500">SECTIONS</p>
              <p className="mt-1 text-3xl font-semibold text-zinc-100">
                {dash?.counts.sections ?? 0}
              </p>
            </CardContent>
          </Card>
        </div>

        <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
          <Card>
            <CardContent className="space-y-4 p-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="mono-label text-zinc-500">CONTINUE</p>
                  <h2 className="text-lg font-semibold text-zinc-100">
                    {dash?.currentProject?.name ?? 'Create your first project'}
                  </h2>
                </div>
                {dash?.currentProject ? (
                  <StatusChip tone="info" label={dash.currentProject.status} />
                ) : null}
              </div>

              <WorkflowBar currentStage="Blueprint" />

              {dash?.currentProject ? (
                <div className="flex flex-wrap gap-2 pt-2">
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

          <Card>
            <CardHeader title="Setup checklist" />
            <CardContent className="space-y-3 text-xs">
              {setupIncomplete ? <ProgressBar value={(doneCount / 4) * 100} /> : null}
              {[
                ['Institution profile', progress?.profile === 'DONE'],
                ['Academic structure', progress?.structure === 'DONE'],
                ['Faculty, subjects, rooms', progress?.resources === 'DONE'],
                ['First project', progress?.firstProject === 'DONE'],
              ].map(([label, done]) => (
                <div key={String(label)} className="flex items-center justify-between">
                  <span className={done ? 'text-emerald-400' : 'text-zinc-400'}>● {label}</span>
                  <span className="mono-label text-zinc-500">{done ? 'DONE' : 'PENDING'}</span>
                </div>
              ))}
              <Link href={routes.setup()} className="block pt-1">
                <Button variant="secondary" className="w-full">
                  Open setup wizard
                </Button>
              </Link>
            </CardContent>
          </Card>
        </div>

        <div className="grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader title="Recent activity" />
            <CardContent className="space-y-3 text-xs">
              {(dash?.recentActivity ?? []).map((a) => (
                <div
                  key={a.id}
                  className="flex items-center justify-between border-b border-white/5 pb-2 last:border-none"
                >
                  <span className="text-zinc-200">
                    {a.action} · {a.targetType}
                  </span>
                  <span className="font-mono text-zinc-500">
                    {new Date(a.createdAt).toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </span>
                </div>
              ))}
              {(dash?.recentActivity.length ?? 0) === 0 ? (
                <p className="text-zinc-500">No recent audit activity.</p>
              ) : null}
            </CardContent>
          </Card>

          <Card>
            <CardHeader title="Faculty workload" />
            <CardContent className="space-y-3 text-xs">
              {(dash?.facultyWorkload ?? []).map((f) => (
                <div key={f.id} className="grid grid-cols-[120px_1fr_50px] items-center gap-3">
                  <span className="truncate text-zinc-200">{f.name}</span>
                  <div className="h-2 rounded-full bg-zinc-800">
                    <div
                      className="h-2 rounded-full bg-zinc-300"
                      style={{ width: `${f.percent}%` }}
                    />
                  </div>
                  <span className="font-mono text-right text-zinc-400">
                    {f.load}/{f.max}
                  </span>
                </div>
              ))}
              {(dash?.facultyWorkload.length ?? 0) === 0 ? (
                <p className="text-zinc-500">No scheduled faculty workload yet.</p>
              ) : null}
            </CardContent>
          </Card>
        </div>
      </main>
    </div>
  );
}
