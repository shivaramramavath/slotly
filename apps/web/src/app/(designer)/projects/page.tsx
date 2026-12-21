'use client';

import * as React from 'react';
import Link from 'next/link';
import type { ProjectStatus } from '@slotly/contracts';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { PageHeader } from '@/components/ui/page-header';
import { ProgressBar } from '@/components/ui/progress-bar';
import { StatusChip, type StatusTone } from '@/components/ui/status-chip';
import { TopNav } from '@/components/ui/top-nav';
import { useToast } from '@/components/ui/toast';
import { apiFetch } from '@/lib/api-client';

interface ProjectRow {
  _id: string;
  name: string;
  term: string;
  academicYear: string;
  status: ProjectStatus;
  readinessPercent: number;
  defaultsUpdated?: boolean;
}

const STATUS_FILTERS: Array<{ id: '' | ProjectStatus; label: string }> = [
  { id: '', label: 'All' },
  { id: 'DRAFT', label: 'Draft' },
  { id: 'IN_PROGRESS', label: 'In Progress' },
  { id: 'READY_TO_PUBLISH', label: 'Ready to Publish' },
  { id: 'PUBLISHED', label: 'Published' },
  { id: 'ARCHIVED', label: 'Archived' },
];

const STATUS_TONE: Record<ProjectStatus, StatusTone> = {
  DRAFT: 'neutral',
  IN_PROGRESS: 'info',
  READY_TO_PUBLISH: 'warning',
  PUBLISHED: 'success',
  ARCHIVED: 'neutral',
};

export default function ProjectsPage() {
  const { pushToast } = useToast();
  const [status, setStatus] = React.useState<'' | ProjectStatus>('');
  const [projects, setProjects] = React.useState<ProjectRow[]>([]);

  const load = React.useCallback(() => {
    const qs = status ? `?status=${status}` : '';
    apiFetch<ProjectRow[]>(`/projects${qs}`).then(setProjects).catch(() => undefined);
  }, [status]);

  React.useEffect(() => {
    load();
  }, [load]);

  async function handleDuplicate(id: string) {
    await apiFetch(`/projects/${id}/duplicate`, { method: 'POST' });
    pushToast('Project duplicated', 'success');
    load();
  }

  async function handleArchive(id: string) {
    await apiFetch(`/projects/${id}/archive`, { method: 'POST' });
    pushToast('Project archived', 'warning');
    load();
  }

  return (
    <div className="min-h-screen pb-16">
      <TopNav role="DESIGNER" />
      <main className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6">
        <PageHeader
          eyebrow="PROJECTS"
          title="Timetable projects"
          description="One project per academic term."
          actions={
            <Link href="/projects/new">
              <Button variant="primary">New project →</Button>
            </Link>
          }
        />

        <div className="flex flex-wrap gap-2">
          {STATUS_FILTERS.map((f) => (
            <Button
              key={f.label}
              size="sm"
              variant={status === f.id ? 'primary' : 'secondary'}
              onClick={() => setStatus(f.id)}
            >
              {f.label}
            </Button>
          ))}
        </div>

        <div className="grid gap-4 md:grid-cols-3">
          {projects.map((p) => (
            <Card key={p._id}>
              <CardContent className="space-y-4 p-5">
                <div className="flex items-center justify-between gap-2">
                  <StatusChip tone={STATUS_TONE[p.status]} label={p.status} />
                  {p.defaultsUpdated ? <StatusChip tone="info" label="UPDATED" /> : null}
                </div>
                <div>
                  <h2 className="text-base font-semibold text-zinc-100">{p.name}</h2>
                  <p className="text-xs text-zinc-400">
                    {p.term} · {p.academicYear}
                  </p>
                </div>
                <ProgressBar value={p.readinessPercent} label={`${p.readinessPercent}% READY`} />
                <div className="flex gap-2">
                  <Link href={`/projects/${p._id}/blueprint`}>
                    <Button size="sm" variant="primary">
                      Open
                    </Button>
                  </Link>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => void handleDuplicate(p._id)}
                  >
                    Duplicate
                  </Button>
                  {p.status !== 'ARCHIVED' ? (
                    <Button size="sm" variant="ghost" onClick={() => void handleArchive(p._id)}>
                      Archive
                    </Button>
                  ) : null}
                </div>
              </CardContent>
            </Card>
          ))}

          <Card className="border-dashed">
            <CardContent className="flex h-full flex-col items-center justify-center space-y-3 p-6 text-center">
              <div className="text-base font-semibold text-zinc-100">Start a new project</div>
              <p className="text-xs text-zinc-400">
                From academic structure, a template, or a past term.
              </p>
              <Link href="/projects/new">
                <Button variant="primary">Create project</Button>
              </Link>
            </CardContent>
          </Card>
        </div>
      </main>
    </div>
  );
}
