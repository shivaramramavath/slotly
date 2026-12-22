'use client';

import * as React from 'react';
import Link from 'next/link';
import { Activity, ExternalLink, Loader2, XCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ProgressBar } from '@/components/ui/progress-bar';
import { routes } from '@/config/routes';
import type { ActiveGenerationRunDto } from '../../api/dashboard.api';

export interface GenerationStatusPanelProps {
  runs: ActiveGenerationRunDto[];
  onCancel: (projectId: string, runId: string) => Promise<void>;
}

export function GenerationStatusPanel({ runs, onCancel }: GenerationStatusPanelProps) {
  const [confirmId, setConfirmId] = React.useState<string | null>(null);
  const [cancellingId, setCancellingId] = React.useState<string | null>(null);

  if (runs.length === 0) return null;

  return (
    <section aria-label="Active timetable generation" className="space-y-3">
      {runs.map((run) => {
        const runningStage = run.stages?.find((s) => s.status === 'RUNNING')?.name;
        const stageLabel =
          runningStage ??
          (run.status === 'Queued' ? 'Queued for solver worker' : 'Processing timetable candidates');

        return (
          <div
            key={run._id}
            className="rounded-xl border border-sky-500/30 bg-sky-500/[0.07] p-4 shadow-lg transition-colors"
          >
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-3">
                <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-sky-400/30 bg-sky-500/15">
                  <Loader2
                    className="h-4 w-4 text-sky-300 motion-safe:animate-spin"
                    aria-hidden="true"
                  />
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold text-slotly-textPrimary">
                      Generating {run.projectName}
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-full border border-sky-400/30 bg-sky-500/15 px-2 py-0.5 font-mono text-[10px] uppercase text-sky-200">
                      <Activity className="h-2.5 w-2.5" />
                      {run.status ?? 'Running'}
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs text-sky-200/80">
                    Stage: <span className="font-medium text-sky-100">{stageLabel}</span> ·{' '}
                    <span className="font-mono">{run.overallProgress}%</span>
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <Link href={routes.project(run.projectId).generateRun(run._id)}>
                  <Button size="sm" variant="secondary">
                    <ExternalLink className="h-3.5 w-3.5" />
                    View progress
                  </Button>
                </Link>
                {confirmId === run._id ? (
                  <div className="flex items-center gap-1.5">
                    <Button
                      size="sm"
                      variant="danger"
                      disabled={cancellingId === run._id}
                      onClick={() => {
                        setCancellingId(run._id);
                        void onCancel(run.projectId, run._id).finally(() => {
                          setCancellingId(null);
                          setConfirmId(null);
                        });
                      }}
                    >
                      {cancellingId === run._id ? 'Cancelling...' : 'Confirm'}
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => setConfirmId(null)}>
                      Keep
                    </Button>
                  </div>
                ) : (
                  <Button size="sm" variant="ghost" onClick={() => setConfirmId(run._id)}>
                    <XCircle className="h-3.5 w-3.5 text-zinc-400" />
                    Cancel
                  </Button>
                )}
              </div>
            </div>

            <div className="mt-3">
              <ProgressBar value={run.overallProgress} />
            </div>
          </div>
        );
      })}
    </section>
  );
}
