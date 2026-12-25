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

interface ValidationHistoryDto {
  runs: Array<{
    _id: string;
    stage: string;
    blockingCount: number;
    warningCount: number;
    note: string;
    createdAt: string;
  }>;
  resolvedIssues: Array<{
    ruleId: string;
    message: string;
    resolvedAt: string;
  }>;
  isStale: boolean;
  lastValidatedAt: string | null;
}

export default function ValidationHistoryPage() {
  const params = useParams<{ id: string }>();
  const [projectName, setProjectName] = React.useState('Project');
  const [history, setHistory] = React.useState<ValidationHistoryDto | null>(null);

  React.useEffect(() => {
    Promise.all([
      apiFetch<{ project: { name: string } }>(`/projects/${params.id}`),
      apiFetch<ValidationHistoryDto>(`/projects/${params.id}/validation/history`),
    ])
      .then(([projRes, hist]) => {
        setProjectName(projRes.project.name);
        setHistory(hist);
      })
      .catch(() => undefined);
  }, [params.id]);

  return (
    <div className="min-h-screen pb-16">
      <TopNav role="DESIGNER" />
      <main className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6">
        <PageHeader
          eyebrow={`TIMETABLES / ${projectName.toUpperCase()}`}
          title="Validation history"
          description="Every run, kept in order. Resolved issues are listed separately."
          actions={
            <div className="flex items-center gap-2">
              <StatusChip tone="info">Project · In Progress</StatusChip>
              <Link href={`/projects/${params.id}/validate`}>
                <Button variant="secondary">Back to validation</Button>
              </Link>
            </div>
          }
        />

        <WorkflowBar currentStage="Validate" />

        {history?.isStale ? (
          <div className="flex items-center justify-between rounded-lg border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm text-amber-200">
            <span>
              ● The Blueprint changed after the last validation. The result below may be out of
              date.
            </span>
            <Link href={`/projects/${params.id}/validate`}>
              <Button variant="secondary">Run validation again</Button>
            </Link>
          </div>
        ) : null}

        <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
          <Card>
            <CardHeader title="Runs" />
            <CardContent className="space-y-3 text-sm">
              <div className="grid grid-cols-4 gap-2 border-b border-white/10 pb-2 text-[11px] uppercase tracking-wider text-zinc-400">
                <span>Time</span>
                <span>Stage</span>
                <span>Result</span>
                <span>Note</span>
              </div>
              {(history?.runs ?? []).map((r) => (
                <div
                  key={r._id}
                  className="grid grid-cols-4 gap-2 border-b border-white/5 py-2 text-xs last:border-none"
                >
                  <span className="font-mono text-zinc-400">
                    {new Date(r.createdAt).toLocaleString([], {
                      month: 'short',
                      day: '2-digit',
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </span>
                  <span className="capitalize text-zinc-100">{r.stage} validation</span>
                  <span className="text-zinc-300">
                    {r.blockingCount} blocking · {r.warningCount} warning
                  </span>
                  <span className="font-mono text-zinc-400">{r.note}</span>
                </div>
              ))}
              {(history?.runs.length ?? 0) === 0 ? (
                <p className="text-xs text-zinc-500">No validation runs recorded yet.</p>
              ) : null}
            </CardContent>
          </Card>

          <Card>
            <CardHeader title="Resolved issues" />
            <CardContent className="space-y-3 text-sm">
              {(history?.resolvedIssues ?? []).map((res, idx) => (
                <div
                  key={`${res.ruleId}-${idx}`}
                  className="flex items-center justify-between border-b border-white/5 py-2 text-xs last:border-none"
                >
                  <span className="text-emerald-300">● {res.message}</span>
                  <span className="font-mono text-zinc-500">
                    RESOLVED{' '}
                    {new Date(res.resolvedAt).toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </span>
                </div>
              ))}
              {(history?.resolvedIssues.length ?? 0) === 0 ? (
                <p className="text-xs text-zinc-500">No resolved issues yet.</p>
              ) : null}
            </CardContent>
          </Card>
        </div>
      </main>
    </div>
  );
}
