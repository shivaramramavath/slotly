'use client';

import * as React from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { PageHeader } from '@/components/ui/page-header';
import { StatusChip } from '@/components/ui/status-chip';
import { TopNav } from '@/components/ui/top-nav';
import { WorkflowBar } from '@/components/ui/workflow-bar';
import { apiFetch } from '@/shared/api/api-client';

interface RunDetailDto {
  _id: string;
  projectName: string;
  runCode: string;
  status: string;
  blueprintVersion: number;
  constraintVersion: number;
  resourceSnapshotVersion: number;
  alternativesRequested: number;
  timeLimitMinutes: number;
  priorities: { workloadBalance: string; studentGaps: string };
  startedAt: string;
  alternatives: Array<{
    id: string;
    optionKey: string;
    valid: boolean;
    hardViolations: number;
    overallScore: number;
    rank: number | null;
  }>;
}

export default function RunDetailPage() {
  const params = useParams<{ id: string; runId: string }>();
  const [run, setRun] = React.useState<RunDetailDto | null>(null);

  React.useEffect(() => {
    apiFetch<RunDetailDto>(`/projects/${params.id}/generation-runs/${params.runId}`)
      .then(setRun)
      .catch(() => undefined);
  }, [params.id, params.runId]);

  return (
    <div className="min-h-screen pb-16">
      <TopNav role="DESIGNER" />
      <main className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6">
        <PageHeader
          eyebrow={`TIMETABLES / ${run?.projectName.toUpperCase() ?? 'PROJECT'}`}
          title={`Run ${run?.runCode ?? ''}`}
          description="Saved exactly as it ran. Later changes do not alter it."
          actions={
            <div className="flex items-center gap-2">
              <StatusChip tone="info">Project · In Progress</StatusChip>
              <StatusChip tone={run?.status === 'Completed' ? 'success' : 'neutral'}>
                {run?.status ?? 'Loading'}
              </StatusChip>
              <Link href={`/projects/${params.id}/generate/history`}>
                <Button variant="secondary">Back to history</Button>
              </Link>
              <Link href={`/projects/${params.id}/generate/${params.runId}`}>
                <Button variant="primary">Open alternatives</Button>
              </Link>
            </div>
          }
        />

        <WorkflowBar currentStage="Generate" />

        <div className="grid gap-6 lg:grid-cols-2">
          <div className="space-y-6">
            <Card>
              <CardHeader title="Versions used" />
              <CardContent className="space-y-3 text-sm">
                <div className="flex justify-between border-b border-white/5 pb-2">
                  <span className="text-zinc-400">Blueprint version</span>
                  <span className="text-zinc-100">v{run?.blueprintVersion ?? 0}</span>
                </div>
                <div className="flex justify-between border-b border-white/5 pb-2">
                  <span className="text-zinc-400">Constraint version</span>
                  <span className="text-zinc-100">c{run?.constraintVersion ?? 1}</span>
                </div>
                <div className="flex justify-between border-b border-white/5 pb-2">
                  <span className="text-zinc-400">Resource snapshot</span>
                  <span className="text-zinc-100">s{run?.resourceSnapshotVersion ?? 1}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-zinc-400">Date and time</span>
                  <span className="text-zinc-100">
                    {run ? new Date(run.startedAt).toLocaleString() : '—'}
                  </span>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader title="Settings" />
              <CardContent className="space-y-3 text-sm">
                <div className="flex justify-between border-b border-white/5 pb-2">
                  <span className="text-zinc-400">Alternatives</span>
                  <span className="text-zinc-100">{run?.alternativesRequested ?? 3}</span>
                </div>
                <div className="flex justify-between border-b border-white/5 pb-2">
                  <span className="text-zinc-400">Priorities</span>
                  <span className="text-zinc-100">
                    Workload {run?.priorities.workloadBalance ?? 'High'} · Gaps{' '}
                    {run?.priorities.studentGaps ?? 'Medium'}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-zinc-400">Time limit</span>
                  <span className="text-zinc-100">{run?.timeLimitMinutes ?? 2} min</span>
                </div>
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader title="Alternative results" />
            <CardContent className="space-y-3 text-sm">
              <div className="grid grid-cols-5 gap-2 border-b border-white/10 pb-2 text-[11px] uppercase tracking-wider text-zinc-400">
                <span>Option</span>
                <span>Validation</span>
                <span>Hard violations</span>
                <span>Score</span>
                <span>Ranking</span>
              </div>
              {(run?.alternatives ?? []).map((alt) => (
                <div
                  key={alt.id}
                  className="grid grid-cols-5 gap-2 border-b border-white/5 py-2 text-xs last:border-none"
                >
                  <span className="text-zinc-100">Option {alt.optionKey}</span>
                  <span className={alt.valid ? 'text-emerald-400' : 'text-red-400'}>
                    {alt.valid ? 'Valid' : 'Invalid'}
                  </span>
                  <span className="text-zinc-200">{alt.hardViolations}</span>
                  <span className="text-zinc-200">{alt.overallScore}</span>
                  <span className="text-zinc-200">{alt.rank ? `#${alt.rank}` : 'Not ranked'}</span>
                </div>
              ))}
              {(run?.alternatives.length ?? 0) === 0 ? (
                <p className="text-xs text-zinc-500">No alternatives produced for this run.</p>
              ) : null}
            </CardContent>
          </Card>
        </div>
      </main>
    </div>
  );
}
