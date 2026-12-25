'use client';

import * as React from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import type { RuleIssue } from '@slotly/validation';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { PageHeader } from '@/components/ui/page-header';
import { StatusChip } from '@/components/ui/status-chip';
import { TopNav } from '@/components/ui/top-nav';
import { WorkflowBar } from '@/components/ui/workflow-bar';
import { apiFetch } from '@/shared/api/api-client';

interface ValidationRunDto {
  _id: string;
  projectId: string;
  stage: 'blueprint' | 'candidate' | 'final';
  checksCount: number;
  passedCount: number;
  blockingCount: number;
  warningCount: number;
  infoCount: number;
  valid: boolean;
  issues: RuleIssue[];
  createdAt: string;
}

const GROUPS = [
  'Academic structure',
  'Faculty',
  'Rooms & labs',
  'Timetable constraints',
  'Scheduling feasibility',
];

function mapGroup(g: string): string {
  const low = g.toLowerCase();
  if (low.includes('academic') || low.includes('scope')) return 'Academic structure';
  if (low.includes('faculty')) return 'Faculty';
  if (low.includes('room') || low.includes('resource')) return 'Rooms & labs';
  if (low.includes('constraint')) return 'Timetable constraints';
  return 'Scheduling feasibility';
}

export default function ValidationDetailsPage() {
  const params = useParams<{ id: string }>();
  const [projectName, setProjectName] = React.useState('Project');
  const [run, setRun] = React.useState<ValidationRunDto | null>(null);
  const [isStale, setIsStale] = React.useState(false);
  const [selectedIdx, setSelectedIdx] = React.useState(0);
  const [running, setRunning] = React.useState(false);

  const load = React.useCallback(async () => {
    const [projRes, latestRes] = await Promise.all([
      apiFetch<{ project: { name: string } }>(`/projects/${params.id}`),
      apiFetch<{ run: ValidationRunDto; isStale: boolean }>(
        `/projects/${params.id}/validation/latest`,
      ),
    ]);
    setProjectName(projRes.project.name);
    setRun(latestRes.run);
    setIsStale(latestRes.isStale);
  }, [params.id]);

  React.useEffect(() => {
    void load().catch(() => undefined);
  }, [load]);

  const rerun = async () => {
    setRunning(true);
    try {
      const next = await apiFetch<ValidationRunDto>(`/projects/${params.id}/validation/run`, {
        method: 'POST',
      });
      setRun(next);
      setIsStale(false);
      setSelectedIdx(0);
    } finally {
      setRunning(false);
    }
  };

  const issues = run?.issues ?? [];
  const selected = issues[selectedIdx] ?? null;

  return (
    <div className="min-h-screen pb-16">
      <TopNav role="DESIGNER" />
      <main className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6">
        <PageHeader
          eyebrow={`TIMETABLES / ${projectName.toUpperCase()}`}
          title="Validation details"
          description={
            run
              ? run.blockingCount > 0
                ? `Blueprint validation · ${run.blockingCount} blocking error${run.blockingCount === 1 ? '' : 's'} stop generation.`
                : 'Blueprint validation · 0 blocking errors. Ready to generate.'
              : 'Loading validation...'
          }
          actions={
            <div className="flex flex-wrap items-center gap-2">
              <StatusChip tone={run?.valid ? 'success' : 'warning'}>
                {run?.valid ? 'Project · Ready' : 'Project · Validation Required'}
              </StatusChip>
              <Link href={`/projects/${params.id}/validate/history`}>
                <Button variant="secondary">Validation history</Button>
              </Link>
              <Button variant="primary" onClick={() => void rerun()} disabled={running}>
                {running ? 'Validating...' : 'Run validation again'}
              </Button>
            </div>
          }
        />

        <WorkflowBar currentStage="Validate" projectId={params.id} />

        {isStale ? (
          <div className="flex items-center justify-between rounded-lg border border-amber-500/40 bg-amber-500/10 px-4 py-2.5 text-sm text-amber-200">
            <span>The Blueprint or constraints changed after the last validation.</span>
            <Button variant="secondary" onClick={() => void rerun()} disabled={running}>
              Run validation again
            </Button>
          </div>
        ) : null}

        <div className="grid gap-4 md:grid-cols-3">
          <Card className="border-white/25">
            <CardContent className="p-4">
              <p className="mono-label text-zinc-300">BLUEPRINT VALIDATION · THIS SCREEN</p>
              <p className="mt-1 text-xs text-zinc-400">
                Is there enough valid information to generate?
              </p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <p className="mono-label text-zinc-500">GENERATED TIMETABLE VALIDATION</p>
              <p className="mt-1 text-xs text-zinc-500">
                Does each generated option follow every hard rule?
              </p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <p className="mono-label text-zinc-500">FINAL VALIDATION</p>
              <p className="mt-1 text-xs text-zinc-500">
                Is the edited timetable ready to publish?
              </p>
            </CardContent>
          </Card>
        </div>

        <div className="grid gap-3 sm:grid-cols-6">
          <Card>
            <CardContent className="p-4">
              <p className="mono-label text-zinc-500">CHECKS</p>
              <p className="mt-1 text-2xl font-semibold text-zinc-100">{run?.checksCount ?? 0}</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <p className="mono-label text-zinc-500">PASSED</p>
              <p className="mt-1 text-2xl font-semibold text-zinc-100">{run?.passedCount ?? 0}</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <p className="mono-label text-zinc-500">BLOCKING ERRORS</p>
              <p className="mt-1 text-2xl font-semibold text-red-400">{run?.blockingCount ?? 0}</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <p className="mono-label text-zinc-500">WARNINGS</p>
              <p className="mt-1 text-2xl font-semibold text-amber-400">{run?.warningCount ?? 0}</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <p className="mono-label text-zinc-500">INFORMATION</p>
              <p className="mt-1 text-2xl font-semibold text-sky-400">{run?.infoCount ?? 0}</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <p className="mono-label text-zinc-500">LAST VALIDATED</p>
              <p className="mt-1 text-sm font-semibold text-zinc-100">
                {run ? new Date(run.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '—'}
              </p>
            </CardContent>
          </Card>
        </div>

        <div className="grid gap-6 lg:grid-cols-[340px_1fr]">
          <Card>
            <CardContent className="space-y-4 p-4">
              {GROUPS.map((grp) => {
                const grpIssues = issues
                  .map((issue, idx) => ({ issue, idx }))
                  .filter(({ issue }) => mapGroup(issue.group) === grp);
                return (
                  <div key={grp} className="space-y-2">
                    <div className="flex items-center justify-between text-[11px] uppercase tracking-wider text-zinc-400">
                      <span>{grp}</span>
                      <span>{grpIssues.length}</span>
                    </div>
                    {grpIssues.map(({ issue, idx }) => (
                      <button
                        key={`${issue.ruleId}-${idx}`}
                        type="button"
                        onClick={() => setSelectedIdx(idx)}
                        className={`w-full rounded-lg border p-3 text-left transition ${
                          selectedIdx === idx
                            ? 'border-white/30 bg-white/5'
                            : 'border-white/10 hover:border-white/20'
                        }`}
                      >
                        <p className="text-sm font-medium text-zinc-100">{issue.message}</p>
                        <p className="mt-1 text-xs">
                          {issue.severity === 'error' ? (
                            <span className="text-red-400">● Error · Blocking</span>
                          ) : (
                            <span className="text-amber-400">● Warning · Needs attention</span>
                          )}
                        </p>
                      </button>
                    ))}
                  </div>
                );
              })}
            </CardContent>
          </Card>

          <Card>
            <CardContent className="space-y-5 p-6">
              {selected ? (
                <>
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <h2 className="text-lg font-semibold text-zinc-100">{selected.message}</h2>
                      <p className="text-xs text-zinc-400">Rule ID: {selected.ruleId}</p>
                    </div>
                    {selected.severity === 'error' ? (
                      <span className="text-xs font-medium text-red-400">● Error · Blocking</span>
                    ) : (
                      <span className="text-xs font-medium text-amber-400">● Warning · Needs attention</span>
                    )}
                  </div>

                  <div className="space-y-2 border-y border-white/10 py-4 text-sm">
                    <div className="flex justify-between">
                      <span className="text-zinc-400">Project</span>
                      <span className="text-zinc-100">{projectName}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-zinc-400">Stage</span>
                      <span className="text-zinc-100 capitalize">{selected.stage}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-zinc-400">Affected references</span>
                      <span className="text-zinc-100">{selected.entityRefs.join(', ') || '—'}</span>
                    </div>
                  </div>

                  <div>
                    <p className="mono-label text-zinc-500">WHY THIS HAPPENED</p>
                    <p className="mt-1 text-sm text-zinc-300">{selected.message}</p>
                  </div>

                  <div className="space-y-2">
                    <p className="mono-label text-zinc-500">SUGGESTED FIXES</p>
                    <div className="flex items-center justify-between border-b border-white/5 py-2 text-sm">
                      <span className="text-zinc-200">Add or update compatible resources</span>
                      <Link href="/resources">
                        <Button variant="secondary">Open Resource Library</Button>
                      </Link>
                    </div>
                    <div className="flex items-center justify-between border-b border-white/5 py-2 text-sm">
                      <span className="text-zinc-200">Review assignments in Blueprint</span>
                      <Link href={`/projects/${params.id}/blueprint`}>
                        <Button variant="secondary">Open Blueprint</Button>
                      </Link>
                    </div>
                    <div className="flex items-center justify-between py-2 text-sm">
                      <span className="text-zinc-200">Review project constraints &amp; limits</span>
                      <Link href={`/projects/${params.id}/constraints`}>
                        <Button variant="secondary">Open Constraints</Button>
                      </Link>
                    </div>
                  </div>

                  <p className="text-xs text-zinc-500">
                    Nothing is changed until you open a fix and confirm it.
                  </p>
                </>
              ) : (
                <div className="space-y-4">
                  <p className="text-sm text-zinc-300">
                    0 issues found. Your Blueprint is ready for timetable generation.
                  </p>
                  <Link href={`/projects/${params.id}/generate`}>
                    <Button variant="primary">Continue to Generate</Button>
                  </Link>
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <Link href={`/projects/${params.id}/blueprint`}>
                  <Button variant="secondary">Back to Blueprint</Button>
                </Link>
                <Link href={`/projects/${params.id}/generate`}>
                  <Button variant="primary">Continue to Generate</Button>
                </Link>
              </div>
            </CardContent>
          </Card>
        </div>
      </main>
    </div>
  );
}
