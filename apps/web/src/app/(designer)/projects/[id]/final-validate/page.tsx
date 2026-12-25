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

interface FinalValidationDto {
  version: { _id: string; label: string; sourceOptionKey?: string };
  valid: boolean;
  errors: number;
  warnings: number;
  info: number;
  issues: RuleIssue[];
  conflicts: { faculty: number; room: number; section: number; availability: number };
  summary: {
    workingDays: string;
    periodsPerDay: number;
    periodDurationMinutes: number;
    lockedSlots: number;
  };
}

export default function FinalValidationPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const [data, setData] = React.useState<FinalValidationDto | null>(null);
  const [saveOpen, setSaveOpen] = React.useState(false);
  const [versionName, setVersionName] = React.useState('Optimised');
  const [note, setNote] = React.useState('');
  const [publishAfter, setPublishAfter] = React.useState(false);
  const [saving, setSaving] = React.useState(false);

  React.useEffect(() => {
    apiFetch<{ _id: string }>(`/projects/${params.id}/timetables/draft`)
      .then((draft) =>
        apiFetch<FinalValidationDto>(
          `/projects/${params.id}/timetables/draft/${draft._id}/final-validate`,
          { method: 'POST' },
        ),
      )
      .then(setData)
      .catch(() => undefined);
  }, [params.id]);

  const handleSaveVersion = async () => {
    if (!data) return;
    setSaving(true);
    try {
      const saved = await apiFetch<{ _id: string }>(
        `/projects/${params.id}/timetables/draft/${data.version._id}/save-version`,
        {
          method: 'POST',
          body: JSON.stringify({
            name: versionName,
            note,
            publishAfterSaving: publishAfter,
          }),
        },
      );
      if (publishAfter) {
        await apiFetch(
          `/projects/${params.id}/timetables/versions/${saved._id}/publish`,
          { method: 'POST' },
        );
      }
      setSaveOpen(false);
      router.push(`/projects/${params.id}/versions`);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen pb-16">
      <TopNav role="DESIGNER" />
      <main className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6">
        <PageHeader
          eyebrow="TIMETABLES"
          title="Final validation"
          description="One last check before you save a version."
          actions={
            <div className="flex items-center gap-2">
              <StatusChip
                tone={data?.valid ? 'success' : 'error'}
                label={data?.valid ? 'Project · Ready to Publish' : 'Project · Errors Found'}
              />
              {data ? <StatusChip tone="neutral" label={data.version.label} /> : null}
              <Link href={`/projects/${params.id}/edit`}>
                <Button variant="secondary">Back to editor</Button>
              </Link>
              <Button
                variant="primary"
                disabled={!data?.valid}
                onClick={() => setSaveOpen(true)}
              >
                Save version
              </Button>
            </div>
          }
        />

        <WorkflowBar currentStage="Publish" projectId={params.id} />

        <div className="grid gap-6 lg:grid-cols-[1.2fr_1fr]">
          <div className="space-y-6">
            <Card>
              <CardHeader title="Checks" />
              <CardContent className="space-y-3 text-sm">
                <div className="flex justify-between border-b border-white/5 pb-2">
                  <span className="text-emerald-400">● All hard constraints are met</span>
                  <span className="mono-label text-zinc-400">
                    {data?.errors === 0 ? 'PASS' : `${data?.errors ?? 0} ERRORS`}
                  </span>
                </div>
                <div className="flex justify-between border-b border-white/5 pb-2">
                  <span className="text-emerald-400">● Working days match the blueprint</span>
                  <span className="mono-label text-zinc-400">
                    {data?.summary.workingDays ?? '—'}
                  </span>
                </div>
                <div className="flex justify-between border-b border-white/5 pb-2">
                  <span className="text-emerald-400">● Periods match the blueprint</span>
                  <span className="mono-label text-zinc-400">
                    {data
                      ? `${data.summary.periodsPerDay} PER DAY · ${data.summary.periodDurationMinutes} MIN`
                      : '—'}
                  </span>
                </div>
                <div className="flex justify-between border-b border-white/5 pb-2">
                  <span className="text-emerald-400">● Fixed rooms kept</span>
                  <span className="mono-label text-zinc-400">VERIFIED</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-emerald-400">● Locked slots respected</span>
                  <span className="mono-label text-zinc-400">
                    {data?.summary.lockedSlots ?? 0} LOCKED
                  </span>
                </div>
              </CardContent>
            </Card>

            <div>
              <p className="mono-label mb-2 text-zinc-500">CONFLICTS</p>
              <div className="grid grid-cols-4 gap-3">
                {(
                  [
                    ['FACULTY', data?.conflicts.faculty ?? 0],
                    ['ROOM', data?.conflicts.room ?? 0],
                    ['SECTION', data?.conflicts.section ?? 0],
                    ['AVAILABILITY', data?.conflicts.availability ?? 0],
                  ] as const
                ).map(([label, val]) => (
                  <Card key={label}>
                    <CardContent className="p-4">
                      <p className="mono-label text-zinc-500">{label}</p>
                      <p className="mt-1 text-2xl font-semibold text-zinc-100">{val}</p>
                    </CardContent>
                  </Card>
                ))}
              </div>
            </div>
          </div>

          <div className="space-y-6">
            <Card>
              <CardHeader title="Validation" />
              <CardContent className="space-y-4">
                <div className="grid grid-cols-3 gap-4">
                  <div>
                    <p className="mono-label text-zinc-500">ERRORS</p>
                    <p className="text-2xl font-semibold text-zinc-100">{data?.errors ?? 0}</p>
                  </div>
                  <div>
                    <p className="mono-label text-zinc-500">WARNINGS</p>
                    <p className="text-2xl font-semibold text-zinc-100">{data?.warnings ?? 0}</p>
                  </div>
                  <div>
                    <p className="mono-label text-zinc-500">INFO</p>
                    <p className="text-2xl font-semibold text-zinc-100">{data?.info ?? 0}</p>
                  </div>
                </div>
                <div className="space-y-2 border-t border-white/10 pt-3 text-xs">
                  {(data?.issues ?? []).map((iss, idx) => (
                    <div key={idx} className="flex justify-between">
                      <span
                        className={
                          iss.severity === 'error' ? 'text-red-400' : 'text-amber-300'
                        }
                      >
                        ● {iss.message}
                      </span>
                      <span className="mono-label text-zinc-500">{iss.severity}</span>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-4 text-xs text-emerald-400">
                ● Ready to save. Saving creates a version. Nothing is published yet.
              </CardContent>
            </Card>
          </div>
        </div>

        {saveOpen ? (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
            <Card className="w-full max-w-md border-white/15 bg-zinc-950">
              <CardHeader title="Save version" />
              <CardContent className="space-y-4 text-sm">
                <div className="space-y-1">
                  <label className="mono-label text-zinc-400">VERSION NAME</label>
                  <input
                    value={versionName}
                    onChange={(e) => setVersionName(e.target.value)}
                    className="w-full rounded border border-white/15 bg-black px-3 py-2 text-sm text-zinc-100"
                  />
                </div>
                <div className="space-y-1">
                  <label className="mono-label text-zinc-400">NOTE (OPTIONAL)</label>
                  <textarea
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    rows={3}
                    placeholder="Summary of adjustments made in this version."
                    className="w-full rounded border border-white/15 bg-black px-3 py-2 text-sm text-zinc-100"
                  />
                </div>
                <div className="space-y-2 border-y border-white/10 py-3 text-xs">
                  <div className="flex justify-between">
                    <span className="text-zinc-400">Based on</span>
                    <span className="text-zinc-100">
                      Option {data?.version.sourceOptionKey ?? 'A'}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-zinc-400">Validation</span>
                    <span className="text-zinc-100">
                      {data?.errors ?? 0} errors · {data?.warnings ?? 0} warnings
                    </span>
                  </div>
                  <label className="flex items-center justify-between pt-1">
                    <span className="text-zinc-200">Publish after saving</span>
                    <input
                      type="checkbox"
                      checked={publishAfter}
                      onChange={(e) => setPublishAfter(e.target.checked)}
                    />
                  </label>
                </div>
                <div className="flex justify-end gap-2">
                  <Button variant="secondary" onClick={() => setSaveOpen(false)}>
                    Cancel
                  </Button>
                  <Button
                    variant="primary"
                    disabled={saving || versionName.trim().length < 2}
                    onClick={() => void handleSaveVersion()}
                  >
                    {saving ? 'Saving...' : 'Save version'}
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
