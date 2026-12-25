'use client';

import * as React from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { PageHeader } from '@/components/ui/page-header';
import { StatusChip } from '@/components/ui/status-chip';
import { TopNav } from '@/components/ui/top-nav';
import { WorkflowBar } from '@/components/ui/workflow-bar';
import { apiFetch } from '@/shared/api/api-client';

interface RunHistoryItem {
  _id: string;
  runCode: string;
  status: string;
  blueprintVersion: number;
  constraintVersion: number;
  resourceSnapshotVersion: number;
  alternativesRequested: number;
  alternatives: Array<{ valid: boolean }>;
  startedByName: string;
  startedAt: string;
}

export default function GenerationHistoryPage() {
  const params = useParams<{ id: string }>();
  const [projectName, setProjectName] = React.useState('Project');
  const [runs, setRuns] = React.useState<RunHistoryItem[]>([]);

  React.useEffect(() => {
    Promise.all([
      apiFetch<{ project: { name: string } }>(`/projects/${params.id}`),
      apiFetch<RunHistoryItem[]>(`/projects/${params.id}/generation-runs`),
    ])
      .then(([projRes, list]) => {
        setProjectName(projRes.project.name);
        setRuns(list);
      })
      .catch(() => undefined);
  }, [params.id]);

  return (
    <div className="min-h-screen pb-16">
      <TopNav role="DESIGNER" />
      <main className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6">
        <PageHeader
          eyebrow={`TIMETABLES / ${projectName.toUpperCase()}`}
          title="Generation history"
          description="Each run keeps its own versions and results. A new run never overwrites an old one."
          actions={
            <div className="flex items-center gap-2">
              <StatusChip tone="info">Project · In Progress</StatusChip>
              <Link href={`/projects/${params.id}/generate`}>
                <Button variant="primary">Start New Generation Run</Button>
              </Link>
            </div>
          }
        />

        <WorkflowBar currentStage="Generate" />

        <Card>
          <CardContent className="space-y-3 p-6 text-sm">
            <div className="grid grid-cols-[80px_130px_90px_96px_90px_70px_120px_140px_1fr] gap-2 border-b border-white/10 pb-2 text-[11px] uppercase tracking-wider text-zinc-400">
              <span>Run</span>
              <span>When</span>
              <span>Blueprint</span>
              <span>Constraints</span>
              <span>Resources</span>
              <span>Options</span>
              <span>Status</span>
              <span>Validation</span>
              <span className="text-right">Actions</span>
            </div>

            {runs.map((r) => {
              const validCount = r.alternatives.filter((a) => a.valid).length;
              const invalidCount = r.alternatives.length - validCount;
              return (
                <div
                  key={r._id}
                  className="grid grid-cols-[80px_130px_90px_96px_90px_70px_120px_140px_1fr] items-center gap-2 border-b border-white/5 py-2.5 text-xs last:border-none"
                >
                  <span className="font-mono text-zinc-200">{r.runCode}</span>
                  <span className="text-zinc-400">
                    {new Date(r.startedAt).toLocaleString([], {
                      month: 'short',
                      day: '2-digit',
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </span>
                  <span className="text-zinc-200">v{r.blueprintVersion}</span>
                  <span className="text-zinc-200">c{r.constraintVersion}</span>
                  <span className="text-zinc-200">s{r.resourceSnapshotVersion}</span>
                  <span className="text-zinc-200">
                    {r.status === 'Completed' ? r.alternatives.length : '—'}
                  </span>
                  <span
                    className={
                      r.status === 'Completed'
                        ? 'text-emerald-400'
                        : r.status === 'Failed'
                          ? 'text-red-400'
                          : 'text-zinc-400'
                    }
                  >
                    {r.status}
                  </span>
                  <span className="text-zinc-300">
                    {r.status === 'Completed'
                      ? `${validCount} valid${invalidCount > 0 ? ` · ${invalidCount} invalid` : ''}`
                      : '—'}
                  </span>
                  <div className="flex justify-end gap-3 font-mono text-[11px] text-zinc-300">
                    <Link
                      href={`/projects/${params.id}/generate/history/${r._id}`}
                      className="hover:text-white"
                    >
                      VIEW
                    </Link>
                    <Link
                      href={`/projects/${params.id}/generate/${r._id}`}
                      className="hover:text-white"
                    >
                      ALTERNATIVES
                    </Link>
                  </div>
                </div>
              );
            })}

            {runs.length === 0 ? (
              <p className="text-xs text-zinc-500">No generation runs yet.</p>
            ) : null}

            <p className="pt-2 text-xs text-zinc-500">
              Changing the Blueprint or resources later does not change any run above.
            </p>
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
