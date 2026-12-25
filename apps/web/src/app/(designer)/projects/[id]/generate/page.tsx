'use client';

import * as React from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import type { OptimizationPriorities, SoftPriority } from '@slotly/contracts';
import type { RuleIssue } from '@slotly/validation';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { PageHeader } from '@/components/ui/page-header';
import { StatusChip } from '@/components/ui/status-chip';
import { TopNav } from '@/components/ui/top-nav';
import { WorkflowBar } from '@/components/ui/workflow-bar';
import { apiFetch } from '@/shared/api/api-client';

interface GenerateSetupData {
  project: {
    _id: string;
    name: string;
    academicYear: string;
    term: string;
    blueprintId: string;
  };
  snapshot: {
    snapshotVersion: number;
    timetableDefaults: { workingDays: string[]; periodsPerDay: number; periodDurationMinutes: number };
    resources: { faculty: unknown[]; rooms: unknown[] };
  } | null;
  blueprintRev: number;
  sectionsCount: number;
  subjectsCount: number;
  scopeLabel: string;
  validation: {
    valid: boolean;
    blockingCount: number;
    warningCount: number;
    infoCount: number;
    issues: RuleIssue[];
    createdAt: string;
  };
}

export default function GenerateTimetablePage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const [setup, setSetup] = React.useState<GenerateSetupData | null>(null);
  const [alternatives, setAlternatives] = React.useState(3);
  const [timeLimitMinutes, setTimeLimitMinutes] = React.useState(2);
  const [seed, setSeed] = React.useState(42);
  const [showAdvanced, setShowAdvanced] = React.useState(false);
  const [priorities, setPriorities] = React.useState<OptimizationPriorities>({
    workloadBalance: 'High',
    studentGaps: 'Medium',
    evenDistribution: 'Medium',
    roomUtilization: 'Medium',
    labScheduling: 'High',
  });
  const [confirmOpen, setConfirmOpen] = React.useState(false);
  const [starting, setStarting] = React.useState(false);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  React.useEffect(() => {
    Promise.all([
      apiFetch<{
        project: GenerateSetupData['project'];
        snapshot: GenerateSetupData['snapshot'];
      }>(`/projects/${params.id}`),
      apiFetch<{ run: GenerateSetupData['validation'] }>(`/projects/${params.id}/validation/latest`),
    ])
      .then(async ([projRes, valRes]) => {
        const bpRes = await apiFetch<{
          state: {
            rev: number;
            sections: unknown[];
            subjects: unknown[];
            scope: { yearOfStudy: string; semester: string };
          };
        }>(`/blueprints/${projRes.project.blueprintId}`);
        setSetup({
          project: projRes.project,
          snapshot: projRes.snapshot,
          blueprintRev: bpRes.state.rev,
          sectionsCount: bpRes.state.sections.length,
          subjectsCount: bpRes.state.subjects.length,
          scopeLabel: `${bpRes.state.scope.yearOfStudy} · ${bpRes.state.scope.semester}`,
          validation: valRes.run,
        });
      })
      .catch(() => undefined);
  }, [params.id]);

  const startRun = async () => {
    setStarting(true);
    setErrorMsg(null);
    try {
      const run = await apiFetch<{ _id: string }>(`/projects/${params.id}/generation-runs`, {
        method: 'POST',
        body: JSON.stringify({
          alternatives,
          priorities,
          timeLimitMinutes,
          notifyInApp: true,
          notifyEmail: false,
          seed,
        }),
      });
      setConfirmOpen(false);
      router.push(`/projects/${params.id}/generate/${run._id}`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not start generation');
    } finally {
      setStarting(false);
    }
  };

  const blockingIssues = (setup?.validation.issues ?? []).filter((i) => i.severity === 'error');
  const warningIssues = (setup?.validation.issues ?? []).filter((i) => i.severity === 'warning');
  const isBlocked = (setup?.validation.blockingCount ?? 0) > 0;

  return (
    <div className="min-h-screen pb-16">
      <TopNav role="DESIGNER" />
      <main className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6">
        <PageHeader
          eyebrow={`TIMETABLES / ${setup?.project.name.toUpperCase() ?? 'PROJECT'}`}
          title="Generate timetable"
          description={
            isBlocked
              ? `Generation is blocked by ${blockingIssues.length} blocking error${blockingIssues.length === 1 ? '' : 's'}.`
              : 'Check the setup, then build alternatives.'
          }
          actions={
            <div className="flex flex-wrap items-center gap-2">
              {isBlocked ? (
                <StatusChip tone="warning">Project · Validation Required</StatusChip>
              ) : (
                <>
                  <StatusChip tone="info">Project · In Progress</StatusChip>
                  <StatusChip tone="success">VALIDATED</StatusChip>
                </>
              )}
              <Link href={`/projects/${params.id}/generate/history`}>
                <Button variant="secondary">Generation history</Button>
              </Link>
              {isBlocked ? (
                <Link href={`/projects/${params.id}/validate`}>
                  <Button variant="secondary">Review validation</Button>
                </Link>
              ) : null}
              <Button
                variant="primary"
                disabled={isBlocked || !setup}
                onClick={() => setConfirmOpen(true)}
              >
                Generate Timetable
              </Button>
            </div>
          }
        />

        <WorkflowBar currentStage="Generate" projectId={params.id} />

        {isBlocked ? (
          <div className="rounded-lg border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm text-red-200">
            ● Fix the blocking errors first. Warnings alone would not stop generation.
          </div>
        ) : null}

        {errorMsg ? (
          <div className="rounded-lg border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm text-red-200">
            {errorMsg}
          </div>
        ) : null}

        <div className="grid gap-6 lg:grid-cols-2">
          <div className="space-y-6">
            <Card>
              <CardHeader title="Setup summary" />
              <CardContent className="space-y-3 text-sm">
                <div className="flex justify-between border-b border-white/5 pb-2">
                  <span className="text-zinc-400">Project</span>
                  <span className="text-zinc-100">{setup?.project.name ?? '—'}</span>
                </div>
                <div className="flex justify-between border-b border-white/5 pb-2">
                  <span className="text-zinc-400">Academic year · term</span>
                  <span className="text-zinc-100">
                    {setup ? `${setup.project.academicYear} · ${setup.project.term}` : '—'}
                  </span>
                </div>
                <div className="flex justify-between border-b border-white/5 pb-2">
                  <span className="text-zinc-400">Scope</span>
                  <span className="text-zinc-100">{setup?.scopeLabel ?? '—'}</span>
                </div>
                <div className="flex justify-between border-b border-white/5 pb-2">
                  <span className="text-zinc-400">Blueprint version</span>
                  <span className="text-zinc-100">
                    v{setup?.blueprintRev ?? 0} · snapshot s{setup?.snapshot?.snapshotVersion ?? 1}
                  </span>
                </div>
                <div className="flex justify-between border-b border-white/5 pb-2">
                  <span className="text-zinc-400">Sections</span>
                  <span className="text-zinc-100">{setup?.sectionsCount ?? 0}</span>
                </div>
                <div className="flex justify-between border-b border-white/5 pb-2">
                  <span className="text-zinc-400">Subjects</span>
                  <span className="text-zinc-100">{setup?.subjectsCount ?? 0}</span>
                </div>
                <div className="flex justify-between border-b border-white/5 pb-2">
                  <span className="text-zinc-400">Faculty available</span>
                  <span className="text-zinc-100">
                    {setup?.snapshot?.resources.faculty.length ?? 0}
                  </span>
                </div>
                <div className="flex justify-between border-b border-white/5 pb-2">
                  <span className="text-zinc-400">Rooms and labs usable</span>
                  <span className="text-zinc-100">
                    {setup?.snapshot?.resources.rooms.length ?? 0}
                  </span>
                </div>
                <div className="flex justify-between border-b border-white/5 pb-2">
                  <span className="text-zinc-400">Working days</span>
                  <span className="text-zinc-100">
                    {setup?.snapshot?.timetableDefaults.workingDays.join(', ') ?? 'Mon – Sat'}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-zinc-400">Periods per day</span>
                  <span className="text-zinc-100">
                    {setup?.snapshot?.timetableDefaults.periodsPerDay ?? 6} ·{' '}
                    {setup?.snapshot?.timetableDefaults.periodDurationMinutes ?? 50} min
                  </span>
                </div>
                <p className="pt-2 text-xs text-zinc-500">
                  All values come from this project&apos;s snapshot. Resource changes do not alter
                  it unless you update it.
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="flex items-center justify-between p-5 text-sm">
                <span className="font-medium text-zinc-100">Hard constraints</span>
                <div className="flex items-center gap-3">
                  <span className="text-zinc-400">12 rules, all on</span>
                  <Link
                    href={`/projects/${params.id}/constraints`}
                    className="mono-label text-zinc-200 underline-offset-4 hover:underline"
                  >
                    EDIT
                  </Link>
                </div>
              </CardContent>
            </Card>
          </div>

          <div className="space-y-6">
            <Card className={isBlocked ? 'border-red-500/40' : ''}>
              <CardHeader title="Validation readiness" />
              <CardContent className="space-y-4">
                <div className="grid grid-cols-3 gap-4">
                  <div>
                    <p className="mono-label text-zinc-500">ERRORS</p>
                    <p
                      className={`text-2xl font-semibold ${
                        isBlocked ? 'text-red-400' : 'text-zinc-100'
                      }`}
                    >
                      {setup?.validation.blockingCount ?? 0}
                    </p>
                  </div>
                  <div>
                    <p className="mono-label text-zinc-500">WARNINGS</p>
                    <p className="text-2xl font-semibold text-zinc-100">
                      {setup?.validation.warningCount ?? 0}
                    </p>
                  </div>
                  <div>
                    <p className="mono-label text-zinc-500">INFO</p>
                    <p className="text-2xl font-semibold text-zinc-100">
                      {setup?.validation.infoCount ?? 0}
                    </p>
                  </div>
                </div>

                {isBlocked ? (
                  <div className="space-y-2 border-t border-white/10 pt-3">
                    {blockingIssues.map((iss, idx) => (
                      <div key={idx} className="flex items-center justify-between text-xs">
                        <div>
                          <p className="text-red-300">● {iss.message}</p>
                          <p className="text-zinc-500">Generation is blocked</p>
                        </div>
                        <Link href={`/projects/${params.id}/blueprint`}>
                          <Button variant="secondary">Fix</Button>
                        </Link>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="space-y-2 border-t border-white/10 pt-3">
                    {warningIssues.map((iss, idx) => (
                      <div key={idx} className="flex items-center justify-between text-xs">
                        <p className="text-amber-300">● {iss.message}</p>
                        <Link href={`/projects/${params.id}/validate`}>
                          <Button variant="secondary">Review</Button>
                        </Link>
                      </div>
                    ))}
                    <p className="text-xs text-emerald-400">
                      ● No blocking errors. Warnings stay visible but do not stop generation.
                    </p>
                  </div>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader title="Alternatives" />
              <CardContent className="flex items-center justify-between text-sm">
                <div>
                  <p className="text-zinc-100">Number of options</p>
                  <p className="text-xs text-zinc-400">Between 1 and 5.</p>
                </div>
                <div className="flex items-center gap-3 rounded border border-white/10 px-3 py-1">
                  <button
                    type="button"
                    onClick={() => setAlternatives((n) => Math.max(1, n - 1))}
                    className="text-zinc-400 hover:text-white"
                  >
                    −
                  </button>
                  <span className="w-4 text-center text-zinc-100">{alternatives}</span>
                  <button
                    type="button"
                    onClick={() => setAlternatives((n) => Math.min(5, n + 1))}
                    className="text-zinc-400 hover:text-white"
                  >
                    +
                  </button>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader title="Optimization priorities" />
              <CardContent className="space-y-3 text-sm">
                {(
                  [
                    ['workloadBalance', 'Faculty workload balance'],
                    ['studentGaps', 'Minimise student gaps'],
                    ['evenDistribution', 'Even subject distribution'],
                    ['roomUtilization', 'Room utilization'],
                    ['labScheduling', 'Laboratory scheduling'],
                  ] as Array<[keyof OptimizationPriorities, string]>
                ).map(([key, label]) => (
                  <div
                    key={key}
                    className="flex items-center justify-between border-b border-white/5 pb-2 last:border-none"
                  >
                    <span className="text-zinc-200">{label}</span>
                    <div className="flex gap-2 text-xs">
                      {(['High', 'Medium', 'Low'] as SoftPriority[]).map((lvl) => (
                        <button
                          key={lvl}
                          type="button"
                          onClick={() => setPriorities((p) => ({ ...p, [key]: lvl }))}
                          className={`rounded px-2 py-0.5 ${
                            priorities[key] === lvl
                              ? 'bg-white/15 font-medium text-white'
                              : 'text-zinc-400 hover:text-zinc-200'
                          }`}
                        >
                          {lvl}
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </CardContent>
            </Card>

            <Card>
              <CardHeader title="Time limit" />
              <CardContent className="space-y-2 text-sm">
                <div className="flex items-center justify-between">
                  <span className="text-zinc-100">Stop searching after</span>
                  <div className="flex items-center gap-2">
                    <div className="flex items-center gap-3 rounded border border-white/10 px-3 py-1">
                      <button
                        type="button"
                        onClick={() => setTimeLimitMinutes((m) => Math.max(1, m - 1))}
                        className="text-zinc-400 hover:text-white"
                      >
                        −
                      </button>
                      <span className="w-4 text-center text-zinc-100">{timeLimitMinutes}</span>
                      <button
                        type="button"
                        onClick={() => setTimeLimitMinutes((m) => Math.min(15, m + 1))}
                        className="text-zinc-400 hover:text-white"
                      >
                        +
                      </button>
                    </div>
                    <span className="mono-label text-zinc-400">MIN</span>
                  </div>
                </div>
                <p className="text-xs text-zinc-500">
                  Longer generation time may allow Slotly to explore more timetable combinations. It
                  does not guarantee a better result.
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-5">
                <button
                  type="button"
                  onClick={() => setShowAdvanced((v) => !v)}
                  className="flex w-full items-center justify-between text-sm text-zinc-100"
                >
                  <span>Advanced algorithm settings</span>
                  <span className="mono-label text-zinc-400">
                    {showAdvanced ? 'EXPANDED ▾' : 'COLLAPSED ▸'}
                  </span>
                </button>
                {showAdvanced ? (
                  <div className="mt-4 flex items-center justify-between border-t border-white/10 pt-3 text-sm">
                    <span className="text-zinc-400">Deterministic seed</span>
                    <input
                      type="number"
                      value={seed}
                      onChange={(e) => setSeed(Number(e.target.value) || 42)}
                      className="w-28 rounded border border-white/15 bg-zinc-950 px-2 py-1 text-right font-mono text-xs text-zinc-100"
                    />
                  </div>
                ) : null}
              </CardContent>
            </Card>
          </div>
        </div>

        {confirmOpen ? (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
            <Card className="w-full max-w-md border-white/15 bg-zinc-950">
              <CardHeader title="Generate timetable?" />
              <CardContent className="space-y-4 text-sm">
                <div className="space-y-2 border-y border-white/10 py-3">
                  <div className="flex justify-between">
                    <span className="text-zinc-400">Project</span>
                    <span className="text-zinc-100">{setup?.project.name}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-zinc-400">Blueprint version</span>
                    <span className="text-zinc-100">v{setup?.blueprintRev}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-zinc-400">Sections</span>
                    <span className="text-zinc-100">{setup?.sectionsCount}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-zinc-400">Alternatives</span>
                    <span className="text-zinc-100">{alternatives}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-zinc-400">Priorities</span>
                    <span className="text-zinc-100">
                      Workload {priorities.workloadBalance} · Gaps {priorities.studentGaps} ·
                      Distribution {priorities.evenDistribution}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-zinc-400">Validation</span>
                    <span className="text-emerald-400">
                      ● 0 blocking · {setup?.validation.warningCount ?? 0} warnings
                    </span>
                  </div>
                </div>
                <p className="text-xs text-zinc-400">
                  Slotly uses the current Blueprint and constraint snapshot. Your Blueprint and any
                  published timetable stay unchanged.
                </p>
                <div className="flex justify-end gap-2">
                  <Button variant="secondary" onClick={() => setConfirmOpen(false)}>
                    Cancel
                  </Button>
                  <Button
                    variant="primary"
                    onClick={() => void startRun()}
                    disabled={starting}
                  >
                    {starting ? 'Starting...' : 'Generate Timetable'}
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
