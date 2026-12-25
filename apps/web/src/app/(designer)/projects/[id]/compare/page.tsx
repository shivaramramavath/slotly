'use client';

import * as React from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { PageHeader } from '@/components/ui/page-header';
import { StatusChip } from '@/components/ui/status-chip';
import { TopNav } from '@/components/ui/top-nav';
import { WorkflowBar } from '@/components/ui/workflow-bar';
import { apiFetch } from '@/shared/api/api-client';

interface CompareRunDto {
  _id: string;
  projectName: string;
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
    cells: Array<{ day: string; period: number }>;
  }>;
  recommendationReason?: string;
}

export default function CompareOptionsPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const [run, setRun] = React.useState<CompareRunDto | null>(null);
  const [selectedId, setSelectedId] = React.useState<string | null>(null);

  React.useEffect(() => {
    apiFetch<CompareRunDto[]>(`/projects/${params.id}/generation-runs`)
      .then((runs) => {
        const latestCompleted = runs.find((r) => r.alternatives.length > 0) ?? null;
        setRun(latestCompleted);
        const rec = latestCompleted?.alternatives.find((a) => a.recommended);
        if (rec) setSelectedId(rec.id);
      })
      .catch(() => undefined);
  }, [params.id]);

  const openInEditor = async (optionId: string) => {
    if (!run) return;
    await apiFetch(
      `/projects/${params.id}/generation-runs/${run._id}/alternatives/${optionId}/open-in-editor`,
      { method: 'POST' },
    );
    router.push(`/projects/${params.id}/edit`);
  };

  return (
    <div className="min-h-screen pb-16">
      <TopNav role="DESIGNER" />
      <main className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6">
        <PageHeader
          eyebrow={`TIMETABLES / ${run?.projectName.toUpperCase() ?? 'PROJECT'}`}
          title="Compare options"
          description="Pick one valid option to refine. You can edit it next."
          actions={
            <div className="flex items-center gap-2">
              <StatusChip tone="info" label="Project · In Progress" />
              <Link href={`/projects/${params.id}/generate`}>
                <Button variant="secondary">Regenerate</Button>
              </Link>
            </div>
          }
        />

        <WorkflowBar currentStage="Compare" projectId={params.id} />

        {!run ? (
          <Card>
            <CardContent className="space-y-3 p-6 text-sm text-zinc-400">
              <p>No completed generation runs to compare yet.</p>
              <Link href={`/projects/${params.id}/generate`}>
                <Button variant="primary">Generate Timetable</Button>
              </Link>
            </CardContent>
          </Card>
        ) : (
          <>
            <div className="grid gap-6 md:grid-cols-3">
              {run.alternatives.map((alt) => (
                <Card
                  key={alt.id}
                  className={
                    selectedId === alt.id || alt.recommended
                      ? 'border-white/35'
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
                      {alt.recommended ? <StatusChip tone="neutral" label="Recommended" /> : null}
                    </div>

                    {/* Miniature timetable thumbnail */}
                    <div className="grid grid-cols-6 gap-1 rounded border border-white/10 bg-black/30 p-2">
                      {Array.from({ length: 24 }).map((_, idx) => (
                        <div
                          key={idx}
                          className={`h-2 rounded-sm ${
                            idx < alt.cells.length ? 'bg-zinc-400/70' : 'bg-zinc-800/70'
                          }`}
                        />
                      ))}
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
                            onClick={() => void openInEditor(alt.id)}
                          >
                            Open in Editor
                          </Button>
                          <Button variant="secondary" onClick={() => setSelectedId(alt.id)}>
                            {selectedId === alt.id ? 'Selected' : 'Select'}
                          </Button>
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
          </>
        )}
      </main>
    </div>
  );
}
