'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import type { TemplateVisibility } from '@slotly/contracts';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { PageHeader } from '@/components/ui/page-header';
import { StatusChip } from '@/components/ui/status-chip';
import { TopNav } from '@/components/ui/top-nav';
import { useToast } from '@/components/ui/toast';
import { apiFetch } from '@/shared/api/api-client';

interface TemplateRow {
  _id: string;
  name: string;
  description: string;
  visibility: TemplateVisibility;
  usageCount: number;
}

export default function TemplatesPage() {
  const router = useRouter();
  const { pushToast } = useToast();
  const [templates, setTemplates] = React.useState<TemplateRow[]>([]);
  const [tab, setTab] = React.useState<'all' | TemplateVisibility>('all');
  const [deleteTarget, setDeleteTarget] = React.useState<TemplateRow | null>(null);

  const load = React.useCallback(() => {
    apiFetch<TemplateRow[]>('/templates').then(setTemplates).catch(() => undefined);
  }, []);

  React.useEffect(() => {
    load();
  }, [load]);

  async function useTemplate(tpl: TemplateRow) {
    const proj = await apiFetch<{ _id: string }>('/projects', {
      method: 'POST',
      body: {
        name: `${tpl.name} · New Term`,
        term: 'Autumn 2026',
        startFrom: 'template',
        sourceTemplateId: tpl._id,
      },
    });
    router.push(`/projects/${proj._id}/blueprint`);
  }

  async function handleDelete() {
    if (!deleteTarget) return;
    await apiFetch(`/templates/${deleteTarget._id}`, { method: 'DELETE' });
    setDeleteTarget(null);
    pushToast('Template deleted', 'warning');
    load();
  }

  const visible = templates.filter((t) => tab === 'all' || t.visibility === tab);

  return (
    <div className="min-h-screen pb-16">
      <TopNav role="DESIGNER" />
      <main className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6">
        <PageHeader
          eyebrow="TIMETABLES / TEMPLATES"
          title="Blueprint templates"
          description="Reuse academic structures and constraint defaults. Faculty, subjects, and rooms are never copied by default."
        />

        <div className="flex gap-2">
          {(['all', 'private', 'institution', 'public'] as const).map((t) => (
            <Button
              key={t}
              size="sm"
              variant={tab === t ? 'primary' : 'secondary'}
              onClick={() => setTab(t)}
            >
              {t}
            </Button>
          ))}
        </div>

        <div className="grid gap-4 md:grid-cols-3">
          {visible.map((tpl) => (
            <Card key={tpl._id}>
              <CardContent className="space-y-4 p-5">
                <div className="flex items-center justify-between">
                  <h2 className="font-semibold text-zinc-100">{tpl.name}</h2>
                  <StatusChip tone="neutral" label={tpl.visibility} />
                </div>
                <p className="text-xs text-zinc-400">{tpl.description || 'Reusable blueprint'}</p>
                <div className="flex gap-2">
                  <Button size="sm" variant="primary" onClick={() => void useTemplate(tpl)}>
                    Use template
                  </Button>
                  <Button size="sm" variant="danger" onClick={() => setDeleteTarget(tpl)}>
                    Delete
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      </main>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={`Delete template "${deleteTarget?.name ?? ''}"?`}
        description="Existing projects created from this template are not affected."
        destructive
        onConfirm={() => void handleDelete()}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
