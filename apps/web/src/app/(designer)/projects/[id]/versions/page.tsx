'use client';

import * as React from 'react';
import { clientEnv } from '@/config/env';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { PageHeader } from '@/components/ui/page-header';
import { StatusChip } from '@/components/ui/status-chip';
import { TopNav } from '@/components/ui/top-nav';
import { WorkflowBar } from '@/components/ui/workflow-bar';
import { apiFetch } from '@/shared/api/api-client';

interface VersionDto {
  _id: string;
  versionNumber: number;
  label: string;
  status: 'Draft' | 'Validated' | 'Published' | 'Archived';
  validationSummary?: { errors: number; warnings: number };
  publishedAt?: string;
  publishedByName?: string;
  publicShareEnabled?: boolean;
  publicShareToken?: string | null;
  createdAt: string;
}

export default function VersionsAndPublishingPage() {
  const params = useParams<{ id: string }>();
  const [projectName, setProjectName] = React.useState('Project');
  const [versions, setVersions] = React.useState<VersionDto[]>([]);
  const [diff, setDiff] = React.useState<{
    moved: number;
    facultyChanged: number;
    roomsChanged: number;
  } | null>(null);
  const [publishTarget, setPublishTarget] = React.useState<VersionDto | null>(null);
  const [publishedResult, setPublishedResult] = React.useState<{
    version: VersionDto;
    replacedVersionLabel: string | null;
    notifiedCounts: { faculty: number; students: number; viewers: number };
  } | null>(null);
  const [publicToken, setPublicToken] = React.useState<string | null>(null);

  const load = React.useCallback(async () => {
    const [projRes, list] = await Promise.all([
      apiFetch<{ project: { name: string } }>(`/projects/${params.id}`),
      apiFetch<VersionDto[]>(`/projects/${params.id}/timetables/versions`),
    ]);
    setProjectName(projRes.project.name);
    setVersions(list);
    const pub = list.find((v) => v.status === 'Published');
    if (pub?.publicShareEnabled && pub.publicShareToken) setPublicToken(pub.publicShareToken);

    if (list.length >= 2) {
      const d = await apiFetch<{ moved: number; facultyChanged: number; roomsChanged: number }>(
        `/projects/${params.id}/timetables/diff?a=${list[0]!._id}&b=${list[1]!._id}`,
      );
      setDiff(d);
    }
  }, [params.id]);

  React.useEffect(() => {
    void load().catch(() => undefined);
  }, [load]);

  const confirmPublish = async () => {
    if (!publishTarget) return;
    const res = await apiFetch<{
      version: VersionDto;
      replacedVersionLabel: string | null;
      notifiedCounts: { faculty: number; students: number; viewers: number };
    }>(`/projects/${params.id}/timetables/versions/${publishTarget._id}/publish`, {
      method: 'POST',
    });
    setPublishTarget(null);
    setPublishedResult(res);
    await load();
  };

  const toggleShareLink = async (versionId: string, enabled: boolean) => {
    const res = await apiFetch<{ enabled: boolean; token: string | null }>(
      `/projects/${params.id}/timetables/versions/${versionId}/public-link`,
      {
        method: 'POST',
        body: JSON.stringify({ enabled, scope: 'WHOLE_INSTITUTION' }),
      },
    );
    setPublicToken(res.token);
  };

  const latestValidated = versions.find((v) => v.status === 'Validated') ?? null;
  const currentPublished = versions.find((v) => v.status === 'Published') ?? null;
  const apiBase = clientEnv.apiUrl;

  if (publishedResult) {
    return (
      <div className="min-h-screen pb-16">
        <TopNav role="DESIGNER" />
        <main className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6">
          <PageHeader
            eyebrow={`TIMETABLES / ${projectName.toUpperCase()}`}
            title={`v${publishedResult.version.versionNumber} is published`}
            description="Faculty, students and viewers can see it now."
            actions={
              <div className="flex items-center gap-2">
                <StatusChip tone="success" label="Project · Published" />
                <StatusChip tone="success" label="Version · Published" />
                <a
                  href={`${apiBase}/projects/${params.id}/timetables/versions/${publishedResult.version._id}/export`}
                >
                  <Button variant="secondary">Export</Button>
                </a>
                <Link href="/dashboard">
                  <Button variant="primary">Back to dashboard</Button>
                </Link>
              </div>
            }
          />
          <WorkflowBar currentStage="Publish" projectId={params.id} />

          <div className="grid gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader title="Published version" />
              <CardContent className="space-y-3 text-sm">
                <div className="flex justify-between border-b border-white/5 pb-2">
                  <span className="text-zinc-400">Version</span>
                  <span className="text-zinc-100">{publishedResult.version.label}</span>
                </div>
                <div className="flex justify-between border-b border-white/5 pb-2">
                  <span className="text-zinc-400">Published by</span>
                  <span className="text-zinc-100">
                    {publishedResult.version.publishedByName ?? 'Designer'}
                  </span>
                </div>
                <div className="flex justify-between border-b border-white/5 pb-2">
                  <span className="text-zinc-400">Replaced</span>
                  <span className="text-zinc-100">
                    {publishedResult.replacedVersionLabel ?? 'None'}
                  </span>
                </div>
                <p className="text-xs text-zinc-500">
                  A published version cannot be edited. Changes create a new draft.
                </p>
              </CardContent>
            </Card>

            <div className="space-y-6">
              <Card>
                <CardHeader title="Who can see it" />
                <CardContent className="space-y-3 text-sm">
                  <div className="flex justify-between">
                    <span className="text-zinc-400">Faculty notified</span>
                    <span className="text-zinc-100">
                      {publishedResult.notifiedCounts.faculty}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-zinc-400">Students notified</span>
                    <span className="text-zinc-100">
                      {publishedResult.notifiedCounts.students}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-zinc-400">Viewers notified</span>
                    <span className="text-zinc-100">
                      {publishedResult.notifiedCounts.viewers}
                    </span>
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader title="Next" />
                <CardContent className="space-y-3 text-sm">
                  <div className="flex items-center justify-between">
                    <span className="text-zinc-200">Share a read-only link</span>
                    <Button
                      variant="secondary"
                      onClick={() =>
                        void toggleShareLink(publishedResult.version._id, !publicToken)
                      }
                    >
                      {publicToken ? 'Revoke link' : 'Create link'}
                    </Button>
                  </div>
                  {publicToken ? (
                    <p className="break-all rounded bg-black/50 p-2 font-mono text-xs text-emerald-300">
                      /public/{publicToken}
                    </p>
                  ) : null}
                  <div className="flex items-center justify-between">
                    <span className="text-zinc-200">Back to the dashboard</span>
                    <Link href="/dashboard">
                      <Button variant="secondary">Open</Button>
                    </Link>
                  </div>
                </CardContent>
              </Card>
            </div>
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen pb-16">
      <TopNav role="DESIGNER" />
      <main className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6">
        <PageHeader
          eyebrow={`TIMETABLES / ${projectName.toUpperCase()}`}
          title="Versions and publishing"
          description="Save versions and publish one."
          actions={
            <div className="flex items-center gap-2">
              <StatusChip
                tone={latestValidated ? 'success' : 'info'}
                label={latestValidated ? 'Project · Ready to Publish' : 'Project · In Progress'}
              />
              <Link href={`/projects/${params.id}/final-validate`}>
                <Button variant="secondary">Save new version</Button>
              </Link>
            </div>
          }
        />

        <WorkflowBar currentStage="Publish" projectId={params.id} />

        <div className="grid gap-6 lg:grid-cols-[1.2fr_1fr]">
          <div className="space-y-6">
            <Card>
              <CardHeader title="Versions" />
              <CardContent className="space-y-3 text-sm">
                {versions.map((v) => (
                  <div
                    key={v._id}
                    className="flex items-center justify-between border-b border-white/5 pb-3 last:border-none"
                  >
                    <div>
                      <p className="font-medium text-zinc-100">{v.label}</p>
                      <p className="mono-label text-[10px] text-zinc-500">
                        {new Date(v.createdAt).toLocaleDateString()}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <StatusChip
                        tone={
                          v.status === 'Published' || v.status === 'Validated'
                            ? 'success'
                            : 'neutral'
                        }
                        label={v.status}
                      />
                      {v.status === 'Archived' || v.status === 'Published' ? (
                        <Button
                          variant="secondary"
                          onClick={async () => {
                            await apiFetch(
                              `/projects/${params.id}/timetables/versions/${v._id}/restore`,
                              { method: 'POST' },
                            );
                            await load();
                          }}
                        >
                          Restore
                        </Button>
                      ) : null}
                    </div>
                  </div>
                ))}
              </CardContent>
            </Card>

            {diff && versions.length >= 2 ? (
              <Card>
                <CardHeader
                  title={`v${versions[0]!.versionNumber} vs v${versions[1]!.versionNumber}`}
                />
                <CardContent className="grid grid-cols-3 gap-4">
                  <div>
                    <p className="mono-label text-zinc-500">MOVED</p>
                    <p className="mt-1 text-2xl font-semibold text-zinc-100">{diff.moved}</p>
                  </div>
                  <div>
                    <p className="mono-label text-zinc-500">FACULTY CHANGED</p>
                    <p className="mt-1 text-2xl font-semibold text-zinc-100">
                      {diff.facultyChanged}
                    </p>
                  </div>
                  <div>
                    <p className="mono-label text-zinc-500">ROOMS CHANGED</p>
                    <p className="mt-1 text-2xl font-semibold text-zinc-100">
                      {diff.roomsChanged}
                    </p>
                  </div>
                </CardContent>
              </Card>
            ) : null}
          </div>

          <div className="space-y-6">
            <Card>
              <CardHeader
                title={
                  latestValidated
                    ? `Publish v${latestValidated.versionNumber}`
                    : 'No validated version ready'
                }
              />
              <CardContent className="space-y-3 text-xs">
                <p className="text-emerald-400">● Draft</p>
                <p className="text-emerald-400">
                  ● Validated{' '}
                  {latestValidated?.validationSummary
                    ? `${latestValidated.validationSummary.errors} errors · ${latestValidated.validationSummary.warnings} warnings`
                    : ''}
                </p>
                <p className="text-zinc-400">● Published</p>
                <p className="text-zinc-400">
                  Publishing replaces {currentPublished ? `v${currentPublished.versionNumber}` : 'previous'}. Faculty, students and viewers see it right away.
                </p>
                <Button
                  variant="primary"
                  className="w-full"
                  disabled={!latestValidated}
                  onClick={() => latestValidated && setPublishTarget(latestValidated)}
                >
                  {latestValidated
                    ? `Publish v${latestValidated.versionNumber}`
                    : 'Validate & save a version first'}
                </Button>
              </CardContent>
            </Card>

            <Card>
              <CardHeader title="Export and share" />
              <CardContent className="space-y-3 text-xs">
                <div className="flex flex-wrap gap-2">
                  {currentPublished || latestValidated ? (
                    <a
                      href={`${apiBase}/projects/${params.id}/timetables/versions/${(currentPublished ?? latestValidated)!._id}/export`}
                    >
                      <Button variant="secondary">Export Excel</Button>
                    </a>
                  ) : null}
                  <Button variant="secondary" onClick={() => window.print()}>
                    Print / PDF
                  </Button>
                </div>
                <div className="flex items-center justify-between border-t border-white/10 pt-3">
                  <span className="text-zinc-400">Public read-only link</span>
                  {currentPublished ? (
                    <Button
                      variant="secondary"
                      onClick={() => void toggleShareLink(currentPublished._id, !publicToken)}
                    >
                      {publicToken ? 'Revoke' : 'Turn on'}
                    </Button>
                  ) : (
                    <span className="text-zinc-500">Publish first</span>
                  )}
                </div>
                {publicToken ? (
                  <p className="break-all rounded bg-black/50 p-2 font-mono text-xs text-emerald-300">
                    /public/{publicToken}
                  </p>
                ) : null}
              </CardContent>
            </Card>
          </div>
        </div>

        {publishTarget ? (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
            <Card className="w-full max-w-md border-white/15 bg-zinc-950">
              <CardHeader
                title={`Publish v${publishTarget.versionNumber}?`}
                subtitle={projectName}
              />
              <CardContent className="space-y-4 text-sm">
                <div className="space-y-2 border-y border-white/10 py-3 text-xs">
                  <div className="flex justify-between">
                    <span className="text-zinc-400">Version</span>
                    <span className="text-zinc-100">
                      v{publishTarget.versionNumber} · {publishTarget.status}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-zinc-400">Replaces</span>
                    <span className="text-zinc-100">
                      {currentPublished
                        ? `v${currentPublished.versionNumber} (will be archived)`
                        : 'None'}
                    </span>
                  </div>
                </div>
                <p className="text-xs text-zinc-400">
                  Faculty, students and viewers will see this timetable right away. A published
                  version cannot be edited. Changes create a new draft.
                </p>
                <div className="flex justify-end gap-2">
                  <Button variant="secondary" onClick={() => setPublishTarget(null)}>
                    Cancel
                  </Button>
                  <Button variant="primary" onClick={() => void confirmPublish()}>
                    Publish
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
