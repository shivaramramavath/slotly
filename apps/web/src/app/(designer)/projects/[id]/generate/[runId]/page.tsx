'use client';

import * as React from 'react';
import { clientEnv } from '@/config/env';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { io } from 'socket.io-client';
import type { SolverFailureDetail } from '@slotly/contracts';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { PageHeader } from '@/components/ui/page-header';
import { StatusChip } from '@/components/ui/status-chip';
import { TopNav } from '@/components/ui/top-nav';
import { WorkflowBar } from '@/components/ui/workflow-bar';
import { apiFetch } from '@/shared/api/api-client';

interface GenerationRunDto {
  _id: string;
  projectId: string;
  projectName: string;
  runCode: string;
  status:
    | 'Queued'
    | 'Starting'
    | 'Running'
    | 'Optimizing'
    | 'Final validation'
    | 'Completed'
    | 'Failed'
    | 'Cancelled';
  overallProgress: number;
  blueprintVersion: number;
  constraintVersion: number;
  resourceSnapshotVersion: number;
  alternativesRequested: number;
  stages: Array<{ index: number; name: string; status: string; detail?: string }>;
  sectionStatuses: Array<{ sectionId: string; name: string; status: string; detail?: string }>;
  logs: string[];
  alternatives: Array<{
    id: string;
    optionKey: string;
    valid: boolean;
    hardViolations: number;
    warnings: number;
    overallScore: number;
    softPreferenceScore: number;
    softPreferenceTotal: number;
    studentGaps: number;
    rank: number | null;
    recommended: boolean;
  }>;
  recommendationReason?: string;
  failureDetail?: SolverFailureDetail;
  partialResult: boolean;
  partialAllocatedSections: string[];
  partialFailedSections: string[];
  elapsedMs?: number;
  startedAt: string;
}

export default function GenerationRunPage() {
  const params = useParams<{ id: string; runId: string }>();
  const router = useRouter();
  const [run, setRun] = React.useState<GenerationRunDto | null>(null);
  const [cancelOpen, setCancelOpen] = React.useState(false);
  const [showPartial, setShowPartial] = React.useState(false);
  const [notifyInApp, setNotifyInApp] = React.useState(true);
  const [notifyEmail, setNotifyEmail] = React.useState(false);

  const loadRun = React.useCallback(async () => {
    const data = await apiFetch<GenerationRunDto>(
      `/projects/${params.id}/generation-runs/${params.runId}`,
    );
    setRun(data);
    return data;
  }, [params.id, params.runId]);

  React.useEffect(() => {
    void loadRun().catch(() => undefined);

    const apiBase = clientEnv.apiUrl;
    const socket = io(`${apiBase}/generation`, { withCredentials: true });
    socket.on('connect', () => {
      socket.emit('gen:join', { runId: params.runId });
    });
    socket.on('gen:progress', () => {
      void loadRun().catch(() => undefined);
    });

    const timer = setInterval(() => {
      void loadRun()
        .then((d) => {
          if (d.status === 'Completed' || d.status === 'Failed' || d.status === 'Cancelled') {
            clearInterval(timer);
          }
        })
        .catch(() => undefined);
    }, 2000);

    return () => {
      clearInterval(timer);
      socket.disconnect();
    };
  }, [loadRun, params.runId]);

  const handleCancel = async () => {
    await apiFetch(`/projects/${params.id}/generation-runs/${params.runId}/cancel`, {
      method: 'POST',
    });
    setCancelOpen(false);
    await loadRun();
  };

  const handleOpenInEditor = async (optionId: string) => {
    await apiFetch(
      `/projects/${params.id}/generation-runs/${params.runId}/alternatives/${optionId}/open-in-editor`,
      { method: 'POST' },
    );
    router.push(`/projects/${params.id}/blueprint`);
  };

  if (!run) {
    return (
      <div className="min-h-screen pb-16">
        <TopNav role="DESIGNER" />
        <main className="mx-auto max-w-6xl px-4 py-8 text-sm text-zinc-400">
          Loading generation run...
        </main>
      </div>
    );
  }

  const isFinished =
    run.status === 'Completed' || run.status === 'Failed' || run.status === 'Cancelled';

  // FAILED / PARTIAL SCREEN
  if (run.status === 'Failed') {
    if (showPartial) {
      return (
        <div className="min-h-screen pb-16">
          <TopNav role="DESIGNER" />
          <main className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6">
            <PageHeader
              eyebrow={`TIMETABLES / ${run.projectName.toUpperCase()}`}
              title="Partial result"
              description="Some sections were allocated before the run failed."
              actions={
                <div className="flex items-center gap-2">
                  <StatusChip tone="info">Project · In Progress</StatusChip>
                  <StatusChip tone="warning">Incomplete</StatusChip>
                  <Button variant="secondary" onClick={() => setShowPartial(false)}>
                    Back to failure
                  </Button>
                </div>
              }
            />
            <WorkflowBar currentStage="Generate" />
            <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm text-amber-200">
              ● Incomplete result. This is not a valid timetable. It cannot be compared, edited or
              published.
            </div>
            <div className="grid gap-6 lg:grid-cols-2">
              <Card>
                <CardHeader title="Allocation before the failure" />
                <CardContent className="space-y-3 text-sm">
                  {run.sectionStatuses.map((s) => (
                    <div
                      key={s.sectionId}
                      className="flex items-center justify-between border-b border-white/5 pb-2 last:border-none"
                    >
                      <span className="text-zinc-100">{s.name}</span>
                      {s.status === 'COMPLETED' ? (
                        <span className="text-xs text-emerald-400">● Allocated</span>
                      ) : (
                        <span className="text-xs text-red-400">● Failed</span>
                      )}
                    </div>
                  ))}
                  <p className="text-xs text-zinc-500">
                    Constraint checking never ran on incomplete results.
                  </p>
                </CardContent>
              </Card>
              <Card>
                <CardHeader title="Next" />
                <CardContent className="space-y-4 text-sm">
                  <div className="flex gap-2">
                    <Link href={`/projects/${params.id}/blueprint`}>
                      <Button variant="primary">Open Blueprint</Button>
                    </Link>
                    <Button variant="secondary" disabled>
                      Retry Generation
                    </Button>
                  </div>
                  <p className="text-xs text-zinc-500">
                    Change the Blueprint or resources, then retry. This partial result is kept for
                    reference only.
                  </p>
                </CardContent>
              </Card>
            </div>
          </main>
        </div>
      );
    }

    const failedStage = run.stages.find((s) => s.status === 'FAILED');
    return (
      <div className="min-h-screen pb-16">
        <TopNav role="DESIGNER" />
        <main className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6">
          <PageHeader
            eyebrow={`TIMETABLES / ${run.projectName.toUpperCase()}`}
            title="Generation failed"
            description="Generation started, then stopped unexpectedly. Nothing here is a valid timetable."
            actions={
              <div className="flex items-center gap-2">
                <StatusChip tone="info">Project · In Progress</StatusChip>
                <StatusChip tone="error">Failed</StatusChip>
                <Button variant="secondary" onClick={() => setShowPartial(true)}>
                  Partial result
                </Button>
              </div>
            }
          />
          <WorkflowBar currentStage="Generate" />

          <div className="grid gap-4 sm:grid-cols-4">
            <Card>
              <CardContent className="p-4">
                <p className="mono-label text-zinc-500">STATUS</p>
                <p className="mt-1 text-lg font-semibold text-red-400">Failed</p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <p className="mono-label text-zinc-500">FAILED STAGE</p>
                <p className="mt-1 text-sm font-semibold text-zinc-100">
                  {failedStage ? `${failedStage.index} · ${failedStage.detail ?? failedStage.name}` : '4 · Allocation'}
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <p className="mono-label text-zinc-500">BLUEPRINT VALIDATION</p>
                <p className="mt-1 text-lg font-semibold text-emerald-400">Passed</p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <p className="mono-label text-zinc-500">PARTIAL RESULT</p>
                <p className="mt-1 text-sm font-semibold text-zinc-100">
                  Incomplete · not usable
                </p>
              </CardContent>
            </Card>
          </div>

          <div className="rounded-lg border border-white/10 bg-zinc-950/60 px-4 py-3 text-sm text-zinc-300">
            ● This is not a validation error. Blueprint validation passed, and generation started.
          </div>

          <div className="grid gap-6 lg:grid-cols-[1fr_1.4fr]">
            <Card>
              <CardHeader title="What ran" />
              <CardContent className="space-y-3 text-xs">
                {run.stages.map((st) => (
                  <div key={st.index} className="flex items-center justify-between">
                    <span className={st.status === 'FAILED' ? 'text-red-400' : 'text-zinc-200'}>
                      ● {st.index} · {st.name}
                    </span>
                    <span className="mono-label text-zinc-400">{st.status.replace('_', ' ')}</span>
                  </div>
                ))}
              </CardContent>
            </Card>

            <div className="space-y-6">
              <Card>
                <CardHeader
                  title={run.failureDetail?.title ?? 'Generation could not finish'}
                  subtitle={run.failureDetail?.reason}
                />
                <CardContent className="space-y-4 text-sm">
                  {run.failureDetail ? (
                    <>
                      <div className="space-y-2 border-y border-white/10 py-3 text-xs">
                        <div className="flex justify-between">
                          <span className="text-zinc-400">Sections</span>
                          <span className="text-zinc-100">
                            {run.failureDetail.sections.join(', ') || '—'}
                          </span>
                        </div>
                        {run.failureDetail.subject ? (
                          <div className="flex justify-between">
                            <span className="text-zinc-400">Subject</span>
                            <span className="text-zinc-100">{run.failureDetail.subject}</span>
                          </div>
                        ) : null}
                        {run.failureDetail.faculty ? (
                          <div className="flex justify-between">
                            <span className="text-zinc-400">Faculty</span>
                            <span className="text-zinc-100">{run.failureDetail.faculty}</span>
                          </div>
                        ) : null}
                        {run.failureDetail.room ? (
                          <div className="flex justify-between">
                            <span className="text-zinc-400">Room</span>
                            <span className="text-zinc-100">{run.failureDetail.room}</span>
                          </div>
                        ) : null}
                      </div>
                      <div className="space-y-2">
                        <p className="mono-label text-zinc-500">WHAT YOU CAN DO</p>
                        {run.failureDetail.suggestions.map((sug, idx) => (
                          <div
                            key={idx}
                            className="flex items-center justify-between border-b border-white/5 pb-2 last:border-none"
                          >
                            <span className="text-xs text-zinc-200">{sug.label}</span>
                            <Link
                              href={
                                sug.hrefSuffix.startsWith('/resources')
                                  ? sug.hrefSuffix
                                  : `/projects/${params.id}${sug.hrefSuffix}`
                              }
                            >
                              <Button variant="secondary">{sug.actionLabel}</Button>
                            </Link>
                          </div>
                        ))}
                      </div>
                    </>
                  ) : null}
                </CardContent>
              </Card>

              <Card>
                <CardHeader title="Recovery" />
                <CardContent className="space-y-3 text-xs">
                  <div className="flex flex-wrap gap-2">
                    <Link href={`/projects/${params.id}/blueprint`}>
                      <Button variant="primary">Open Blueprint</Button>
                    </Link>
                    <Link href="/resources">
                      <Button variant="secondary">Open Resource Library</Button>
                    </Link>
                    <Button variant="secondary" disabled>
                      Retry Generation
                    </Button>
                  </div>
                  <p className="text-zinc-500">
                    Retrying without a change will probably fail again. Your Blueprint and published
                    timetable are unchanged. This run is kept in history as Failed.
                  </p>
                </CardContent>
              </Card>
            </div>
          </div>
        </main>
      </div>
    );
  }

  // COMPLETED SCREEN
  if (run.status === 'Completed') {
    const validCount = run.alternatives.filter((a) => a.valid).length;
    const invalidCount = run.alternatives.length - validCount;
    const allocatedCount = run.sectionStatuses.filter((s) => s.status === 'COMPLETED').length;

    return (
      <div className="min-h-screen pb-16">
        <TopNav role="DESIGNER" />
        <main className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6">
          <PageHeader
            eyebrow={`TIMETABLES / ${run.projectName.toUpperCase()}`}
            title="Generation complete"
            description="Every alternative was validated on its own."
            actions={
              <div className="flex flex-wrap items-center gap-2">
                <StatusChip tone="info">Project · In Progress</StatusChip>
                <StatusChip tone="neutral">Run {run.runCode}</StatusChip>
                <Link href={`/projects/${params.id}/generate`}>
                  <Button variant="secondary">Regenerate</Button>
                </Link>
                <Link href={`/projects/${params.id}/generate/history/${run._id}`}>
                  <Button variant="secondary">Run detail</Button>
                </Link>
              </div>
            }
          />

          <WorkflowBar currentStage="Generate" />

          <div className="grid gap-3 sm:grid-cols-5">
            <Card>
              <CardContent className="p-4">
                <p className="mono-label text-zinc-500">STATUS</p>
                <p className="mt-1 text-lg font-semibold text-zinc-100">Completed</p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <p className="mono-label text-zinc-500">TIME TAKEN</p>
                <p className="mt-1 text-lg font-semibold text-zinc-100">
                  {run.elapsedMs ? `${(run.elapsedMs / 1000).toFixed(1)}s` : '—'}
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <p className="mono-label text-zinc-500">ALTERNATIVES</p>
                <p className="mt-1 text-lg font-semibold text-zinc-100">
                  {run.alternatives.length}
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <p className="mono-label text-zinc-500">VALIDATION</p>
                <p className="mt-1 text-sm font-semibold text-amber-300">
                  {validCount} valid · {invalidCount} invalid
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <p className="mono-label text-zinc-500">SECTIONS ALLOCATED</p>
                <p className="mt-1 text-lg font-semibold text-zinc-100">
                  {allocatedCount} of {run.sectionStatuses.length}
                </p>
              </CardContent>
            </Card>
          </div>

          <div className="grid gap-6 md:grid-cols-3">
            {run.alternatives.map((alt) => (
              <Card
                key={alt.id}
                className={
                  alt.recommended
                    ? 'border-white/30'
                    : !alt.valid
                      ? 'border-red-500/20 opacity-85'
                      : ''
                }
              >
                <CardContent className="space-y-4 p-5 text-sm">
                  <div className="flex items-start justify-between">
                    <div>
                      <h3 className="text-base font-semibold text-zinc-100">
                        Option {alt.optionKey}
                      </h3>
                      <p className={`text-xs ${alt.valid ? 'text-emerald-400' : 'text-red-400'}`}>
                        ● {alt.valid ? 'Valid' : 'Invalid'} · {alt.hardViolations} hard violation
                        {alt.hardViolations === 1 ? '' : 's'}
                      </p>
                    </div>
                    {alt.recommended ? <StatusChip tone="neutral">Recommended</StatusChip> : null}
                  </div>

                  <div className="flex items-baseline justify-between border-b border-white/10 pb-3">
                    <span className="mono-label text-zinc-500">OVERALL SCORE</span>
                    <span
                      className={`text-3xl font-semibold ${
                        alt.valid ? 'text-zinc-100' : 'text-zinc-500 line-through'
                      }`}
                    >
                      {alt.overallScore}
                    </span>
                  </div>

                  <div className="space-y-2 text-xs">
                    <div className="flex justify-between">
                      <span className="text-zinc-400">Hard constraint violations</span>
                      <span className="text-zinc-100">{alt.hardViolations}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-zinc-400">Warnings</span>
                      <span className="text-zinc-100">{alt.warnings}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-zinc-400">Soft preference score</span>
                      <span className="text-zinc-100">
                        {alt.softPreferenceScore} of {alt.softPreferenceTotal}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-zinc-400">Student gaps</span>
                      <span className="text-zinc-100">{alt.studentGaps}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-zinc-400">Ranking</span>
                      <span className="text-zinc-100">
                        {alt.rank ? `#${alt.rank}` : 'Not ranked'}
                      </span>
                    </div>
                  </div>

                  <div className="flex gap-2 pt-2">
                    {alt.valid ? (
                      <>
                        <Button
                          variant={alt.recommended ? 'primary' : 'secondary'}
                          className="flex-1"
                          onClick={() => void handleOpenInEditor(alt.id)}
                        >
                          Open in Editor
                        </Button>
                        <Link href={`/projects/${params.id}/generate/${run._id}/options/${alt.id}`}>
                          <Button variant="secondary">Details</Button>
                        </Link>
                      </>
                    ) : (
                      <>
                        <Button variant="secondary" className="flex-1" disabled>
                          Cannot be opened as publish-ready
                        </Button>
                        <Link href={`/projects/${params.id}/generate/${run._id}/options/${alt.id}`}>
                          <Button variant="secondary">Details</Button>
                        </Link>
                      </>
                    )}
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>

          {run.recommendationReason ? (
            <Card>
              <CardContent className="p-4 text-xs text-zinc-300">
                {run.recommendationReason}
              </CardContent>
            </Card>
          ) : null}

          <Card>
            <CardHeader title="What ran" />
            <CardContent className="grid gap-3 text-xs sm:grid-cols-2">
              {run.stages.map((st) => (
                <div key={st.index} className="flex items-center justify-between">
                  <span className="text-emerald-400">
                    ● {st.index} · {st.name}
                  </span>
                  <span className="mono-label text-zinc-400">{st.status}</span>
                </div>
              ))}
            </CardContent>
          </Card>
        </main>
      </div>
    );
  }

  // RUNNING / QUEUED / CANCELLED SCREEN
  return (
    <div className="min-h-screen pb-16">
      <TopNav role="DESIGNER" />
      <main className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6">
        <PageHeader
          eyebrow={`TIMETABLES / ${run.projectName.toUpperCase()}`}
          title={run.status === 'Cancelled' ? 'Generation cancelled' : 'Generating timetable'}
          description={
            run.status === 'Cancelled'
              ? 'This run was cancelled. Your Blueprint, earlier runs and published timetable are untouched.'
              : 'You can leave this page. The run keeps going and we will notify you.'
          }
          actions={
            <div className="flex items-center gap-2">
              <StatusChip tone="info">Project · In Progress</StatusChip>
              <StatusChip tone="neutral">{run.status}</StatusChip>
              <Link href="/dashboard">
                <Button variant="secondary">Continue in background</Button>
              </Link>
              {!isFinished ? (
                <Button variant="secondary" onClick={() => setCancelOpen(true)}>
                  Cancel generation
                </Button>
              ) : null}
            </div>
          }
        />

        <WorkflowBar currentStage="Generate" />

        <div className="grid gap-6 lg:grid-cols-[1.2fr_1fr]">
          <Card>
            <CardContent className="space-y-6 p-6">
              <div className="flex items-start justify-between">
                <div>
                  <p className="mono-label text-zinc-500">OVERALL PROGRESS</p>
                  <p className="mt-1 text-4xl font-semibold text-zinc-100">
                    {run.overallProgress}%
                  </p>
                </div>
                <div className="text-right text-xs text-zinc-400">
                  <p className="font-mono">ELAPSED {Math.round((Date.now() - new Date(run.startedAt).getTime()) / 1000)}s</p>
                  <p>Estimate not available yet</p>
                </div>
              </div>

              <div className="space-y-3 border-t border-white/10 pt-4 text-xs">
                {run.stages.map((st) => (
                  <div key={st.index} className="flex items-center justify-between">
                    <span
                      className={
                        st.status === 'COMPLETED'
                          ? 'text-emerald-400'
                          : st.status === 'RUNNING'
                            ? 'text-sky-400'
                            : 'text-zinc-400'
                      }
                    >
                      ● {st.index} · {st.name}
                    </span>
                    <span className="mono-label text-zinc-400">{st.status.replace('_', ' ')}</span>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>

          <div className="space-y-6">
            <Card>
              <CardHeader title="Sections" />
              <CardContent className="space-y-2 text-xs">
                {run.sectionStatuses.map((s) => (
                  <div key={s.sectionId} className="flex items-center justify-between">
                    <span className="text-zinc-100">{s.name}</span>
                    <span
                      className={
                        s.status === 'COMPLETED' ? 'text-emerald-400' : 'text-amber-400'
                      }
                    >
                      ● {s.status}
                    </span>
                  </div>
                ))}
                <p className="pt-2 text-zinc-500">
                  {run.sectionStatuses.filter((s) => s.status === 'COMPLETED').length} of{' '}
                  {run.sectionStatuses.length} sections allocated. This is separate from overall
                  progress.
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader title="Live log" />
              <CardContent>
                <div className="max-h-40 space-y-1 overflow-y-auto rounded bg-black/40 p-3 font-mono text-xs text-zinc-300">
                  {run.logs.map((line, idx) => (
                    <div key={idx}>{line}</div>
                  ))}
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader title={`Run ${run.runCode}`} />
              <CardContent className="space-y-3 text-xs">
                <div className="flex justify-between">
                  <span className="text-zinc-400">Candidates being explored</span>
                  <span className="text-zinc-100">{run.alternativesRequested}</span>
                </div>
                <label className="flex items-center justify-between">
                  <span className="text-zinc-200">Notify me in the app</span>
                  <input
                    type="checkbox"
                    checked={notifyInApp}
                    onChange={(e) => setNotifyInApp(e.target.checked)}
                  />
                </label>
                <label className="flex items-center justify-between">
                  <span className="text-zinc-200">Also email me</span>
                  <input
                    type="checkbox"
                    checked={notifyEmail}
                    onChange={(e) => setNotifyEmail(e.target.checked)}
                  />
                </label>
                <p className="text-zinc-500">
                  Status is saved. Leave and come back any time.
                </p>
              </CardContent>
            </Card>
          </div>
        </div>

        {cancelOpen ? (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
            <Card className="w-full max-w-md border-white/15 bg-zinc-950">
              <CardHeader
                title="Cancel this generation?"
                subtitle="This stops the current run. Your Blueprint, any earlier results and your published timetable are not touched."
              />
              <CardContent className="space-y-4 text-sm">
                <div className="space-y-2 border-y border-white/10 py-3 text-xs">
                  <div className="flex justify-between">
                    <span className="text-zinc-400">Run</span>
                    <span className="text-zinc-100">
                      {run.runCode} · {run.overallProgress}%
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-zinc-400">Earlier runs</span>
                    <span className="text-zinc-100">Kept</span>
                  </div>
                </div>
                <div className="flex justify-end gap-2">
                  <Button variant="secondary" onClick={() => setCancelOpen(false)}>
                    Keep running
                  </Button>
                  <Button variant="primary" onClick={() => void handleCancel()}>
                    Cancel run
                  </Button>
                </div>
              </CardContent>
            </Card>
          </div>
        ) : null}
      </main>
    </div>
  );
}
