'use client';

import * as React from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import type { RuleIssue } from '@slotly/validation';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { PageHeader } from '@/components/ui/page-header';
import { StatusChip } from '@/components/ui/status-chip';
import { TopNav } from '@/components/ui/top-nav';
import { WorkflowBar } from '@/components/ui/workflow-bar';
import { apiFetch } from '@/shared/api/api-client';

interface OptionDto {
  id: string;
  optionKey: string;
  valid: boolean;
  hardViolations: number;
  warnings: number;
  overallScore: number;
  softPreferenceScore: number;
  softPreferenceTotal: number;
  studentGaps: number;
  highestFacultyLoad: number;
  highestFacultyMax: number;
  rank: number | null;
  issues: RuleIssue[];
}

interface RunDetailDto {
  _id: string;
  projectName: string;
  alternatives: OptionDto[];
}

export default function OptionDetailPage() {
  const params = useParams<{ id: string; runId: string; optionId: string }>();
  const router = useRouter();
  const [run, setRun] = React.useState<RunDetailDto | null>(null);

  React.useEffect(() => {
    apiFetch<RunDetailDto>(`/projects/${params.id}/generation-runs/${params.runId}`)
      .then(setRun)
      .catch(() => undefined);
  }, [params.id, params.runId]);

  const opt = run?.alternatives.find((a) => a.id === params.optionId) ?? null;

  const openInEditor = async () => {
    await apiFetch(
      `/projects/${params.id}/generation-runs/${params.runId}/alternatives/${params.optionId}/open-in-editor`,
      { method: 'POST' },
    );
    router.push(`/projects/${params.id}/blueprint`);
  };

  if (!run || !opt) {
    return (
      <div className="min-h-screen pb-16">
        <TopNav role="DESIGNER" />
        <main className="mx-auto max-w-6xl px-4 py-8 text-sm text-zinc-400">
          Loading option details...
        </main>
      </div>
    );
  }

  const hardIssues = opt.issues.filter((i) => i.severity === 'error');
  const warningIssues = opt.issues.filter((i) => i.severity === 'warning');
  const validCount = run.alternatives.filter((a) => a.valid).length;

  return (
    <div className="min-h-screen pb-16">
      <TopNav role="DESIGNER" />
      <main className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6">
        <PageHeader
          eyebrow={`TIMETABLES / ${run.projectName.toUpperCase()}`}
          title={`Option ${opt.optionKey}`}
          description={
            opt.valid
              ? 'This option passed its own validation. It has not been edited or published.'
              : 'This option breaks a hard rule. It cannot be selected or opened as publish-ready.'
          }
          actions={
            <div className="flex items-center gap-2">
              <StatusChip tone="info">Project · In Progress</StatusChip>
              <StatusChip tone={opt.valid ? 'success' : 'error'}>
                {opt.valid ? 'Valid' : 'Invalid'}
              </StatusChip>
              <Link href={`/projects/${params.id}/generate/${params.runId}`}>
                <Button variant="secondary">Back to options</Button>
              </Link>
              {opt.valid ? (
                <Button variant="primary" onClick={() => void openInEditor()}>
                  Open in Editor
                </Button>
              ) : (
                <Link href={`/projects/${params.id}/generate`}>
                  <Button variant="secondary">Regenerate</Button>
                </Link>
              )}
            </div>
          }
        />

        <WorkflowBar currentStage="Compare" />

        <div className="grid gap-6 lg:grid-cols-2">
          {opt.valid ? (
            <Card>
              <CardHeader title="Validation of this option" />
              <CardContent className="space-y-3 text-sm">
                {[
                  ['No faculty conflicts', '0'],
                  ['No room conflicts', '0'],
                  ['No section conflicts', '0'],
                  ['Faculty availability respected', 'PASS'],
                  [
                    'Room capacity respected',
                    warningIssues.length > 0 ? `${warningIssues.length} WARNINGS` : 'PASS',
                  ],
                  ['Required sessions scheduled', 'ALL'],
                  ['Lab blocks valid', 'PASS'],
                  ['Workload limits respected', 'PASS'],
                ].map(([label, val]) => (
                  <div
                    key={label}
                    className="flex items-center justify-between border-b border-white/5 pb-2 last:border-none"
                  >
                    <span className="text-emerald-400">● {label}</span>
                    <span className="mono-label text-zinc-400">{val}</span>
                  </div>
                ))}
              </CardContent>
            </Card>
          ) : (
            <Card className="border-red-500/30">
              <CardHeader title={`Hard constraint violation · ${hardIssues.length}`} />
              <CardContent className="space-y-3 text-sm">
                {hardIssues.map((iss, idx) => (
                  <div key={idx} className="space-y-2 border-b border-white/10 pb-3 last:border-none">
                    <p className="text-xs text-red-400">● Error · Blocking</p>
                    <p className="text-zinc-100">{iss.message}</p>
                    <p className="text-xs text-zinc-400">
                      Rule: {iss.ruleId} · Entities: {iss.entityRefs.join(', ')}
                    </p>
                  </div>
                ))}
              </CardContent>
            </Card>
          )}

          <div className="space-y-6">
            <Card>
              <CardHeader title="Scores" />
              <CardContent className="space-y-3 text-sm">
                <div className="flex justify-between border-b border-white/5 pb-2">
                  <span className="text-zinc-400">Overall score</span>
                  <span className="text-zinc-100">
                    {opt.overallScore}
                    {!opt.valid ? ' · not ranked' : ''}
                  </span>
                </div>
                <div className="flex justify-between border-b border-white/5 pb-2">
                  <span className="text-zinc-400">Soft preference score</span>
                  <span className="text-zinc-100">
                    {opt.softPreferenceScore} of {opt.softPreferenceTotal}
                  </span>
                </div>
                {opt.valid ? (
                  <>
                    <div className="flex justify-between border-b border-white/5 pb-2">
                      <span className="text-zinc-400">Highest faculty load</span>
                      <span className="text-zinc-100">
                        {opt.highestFacultyLoad} of {opt.highestFacultyMax} periods
                      </span>
                    </div>
                    <div className="flex justify-between border-b border-white/5 pb-2">
                      <span className="text-zinc-400">Student gaps</span>
                      <span className="text-zinc-100">{opt.studentGaps}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-zinc-400">Ranking</span>
                      <span className="text-zinc-100">
                        #{opt.rank} of {validCount} valid
                      </span>
                    </div>
                  </>
                ) : (
                  <div className="flex justify-between">
                    <span className="text-zinc-400">Warnings</span>
                    <span className="text-zinc-100">{opt.warnings}</span>
                  </div>
                )}
              </CardContent>
            </Card>

            {opt.valid && warningIssues.length > 0 ? (
              <Card>
                <CardHeader title="Warnings that remain" />
                <CardContent className="space-y-3 text-xs">
                  {warningIssues.map((w, idx) => (
                    <div key={idx} className="flex items-center justify-between">
                      <span className="text-amber-300">● {w.message}</span>
                      <Link href={`/projects/${params.id}/validate`}>
                        <Button variant="secondary">Review</Button>
                      </Link>
                    </div>
                  ))}
                </CardContent>
              </Card>
            ) : null}
          </div>
        </div>
      </main>
    </div>
  );
}
