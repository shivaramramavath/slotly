'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import type { InstitutionStructureInput, ProjectStartFrom } from '@slotly/contracts';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { FormField, inputClassName } from '@/components/ui/form-field';
import { PageHeader } from '@/components/ui/page-header';
import { StatusChip } from '@/components/ui/status-chip';
import { TopNav } from '@/components/ui/top-nav';
import { WorkflowBar } from '@/components/ui/workflow-bar';
import { apiFetch } from '@/shared/api/api-client';

export default function NewProjectPage() {
  const router = useRouter();
  const [name, setName] = React.useState('Autumn 2026 · B.Tech CSE');
  const [term, setTerm] = React.useState('Autumn 2026');
  const [department, setDepartment] = React.useState('CSE');
  const [program, setProgram] = React.useState('B.Tech');
  const [startFrom, setStartFrom] = React.useState<ProjectStartFrom>('structure');
  const [structure, setStructure] = React.useState<InstitutionStructureInput | null>(null);
  const [periodsOverride, setPeriodsOverride] = React.useState<number | null>(null);

  React.useEffect(() => {
    apiFetch<InstitutionStructureInput>('/structure').then(setStructure).catch(() => undefined);
  }, []);

  async function handleCreate() {
    const created = await apiFetch<{ _id: string }>('/projects', {
      method: 'POST',
      body: {
        name,
        term,
        department,
        program,
        startFrom,
        ...(periodsOverride !== null ? { overrides: { periodsPerDay: periodsOverride } } : {}),
      },
    });
    router.push(`/projects/${created._id}/blueprint`);
  }

  const defaultPeriods = structure?.timetableDefaults.periodsPerDay ?? 6;
  const activePeriods = periodsOverride ?? defaultPeriods;

  return (
    <div className="min-h-screen pb-16">
      <TopNav role="DESIGNER" />
      <main className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6">
        <PageHeader
          eyebrow="TIMETABLES / PROJECTS"
          title="New project"
          description="Set up a timetable for one academic term."
          actions={
            <>
              <StatusChip tone="neutral" label="Status · Draft" />
              <Link href="/projects">
                <Button variant="secondary">Cancel</Button>
              </Link>
              <Button variant="primary" onClick={() => void handleCreate()}>
                Create project
              </Button>
            </>
          }
        />

        <WorkflowBar currentStage="Blueprint" />

        <div className="grid gap-6 lg:grid-cols-3">
          <div className="space-y-6 lg:col-span-2">
            <Card>
              <CardHeader>
                <span className="mono-label">PROJECT DETAILS</span>
              </CardHeader>
              <CardContent className="grid gap-4 p-6 sm:grid-cols-2">
                <FormField id="np-name" label="PROJECT NAME">
                  <input
                    id="np-name"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className={inputClassName}
                  />
                </FormField>
                <FormField id="np-term" label="ACADEMIC TERM">
                  <input
                    id="np-term"
                    value={term}
                    onChange={(e) => setTerm(e.target.value)}
                    className={inputClassName}
                  />
                </FormField>
                <FormField id="np-dept" label="DEPARTMENT">
                  <input
                    id="np-dept"
                    value={department}
                    onChange={(e) => setDepartment(e.target.value)}
                    className={inputClassName}
                  />
                </FormField>
                <FormField id="np-prog" label="PROGRAM">
                  <input
                    id="np-prog"
                    value={program}
                    onChange={(e) => setProgram(e.target.value)}
                    className={inputClassName}
                  />
                </FormField>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <span className="mono-label">START FROM</span>
              </CardHeader>
              <CardContent className="grid gap-3 p-6 sm:grid-cols-2">
                {(
                  [
                    { id: 'blank', title: 'Blank', desc: 'Empty blueprint' },
                    { id: 'template', title: 'Template', desc: 'Use a saved blueprint' },
                    { id: 'past_term', title: 'Past term', desc: 'Copy a previous term' },
                    {
                      id: 'structure',
                      title: 'Academic structure',
                      desc: 'Build from your levels',
                    },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setStartFrom(opt.id)}
                    className={`rounded-xl border p-4 text-left transition-colors ${
                      startFrom === opt.id
                        ? 'border-yellow-400/70 bg-white/5'
                        : 'border-white/10 hover:bg-white/[0.02]'
                    }`}
                  >
                    <div className="font-medium text-zinc-100">{opt.title}</div>
                    <div className="text-xs text-zinc-400">{opt.desc}</div>
                  </button>
                ))}
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader>
              <span className="mono-label">TIMETABLE SETTINGS</span>
            </CardHeader>
            <CardContent className="space-y-4 p-6 text-sm">
              <p className="text-xs text-zinc-400">
                Inherited from Setup → Institution structure. Change a value to override it for this
                project only.
              </p>

              <div className="flex items-center justify-between">
                <span className="text-zinc-400">Working days</span>
                <div className="flex items-center gap-2">
                  <span className="text-zinc-100">
                    {structure?.timetableDefaults.workingDays.join(' · ') ?? 'Mon – Sat'}
                  </span>
                  <StatusChip tone="neutral" label="INHERITED" />
                </div>
              </div>

              <div className="flex items-center justify-between">
                <span className="text-zinc-400">Periods per day</span>
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    min={1}
                    max={12}
                    value={activePeriods}
                    onChange={(e) => setPeriodsOverride(Number(e.target.value))}
                    className="w-14 rounded border border-white/15 bg-zinc-950 px-2 py-1 text-right font-mono text-xs text-zinc-100"
                  />
                  {periodsOverride !== null && periodsOverride !== defaultPeriods ? (
                    <>
                      <StatusChip tone="info" label="PROJECT OVERRIDE" />
                      <button
                        type="button"
                        onClick={() => setPeriodsOverride(null)}
                        className="mono-label text-zinc-300 hover:text-white"
                      >
                        RESET
                      </button>
                    </>
                  ) : (
                    <StatusChip tone="neutral" label="INHERITED" />
                  )}
                </div>
              </div>

              <div className="flex items-center justify-between">
                <span className="text-zinc-400">Day starts</span>
                <div className="flex items-center gap-2">
                  <span className="text-zinc-100">
                    {structure?.timetableDefaults.dayStart ?? '09:00'}
                  </span>
                  <StatusChip tone="neutral" label="INHERITED" />
                </div>
              </div>

              <Link href="/setup/structure" className="block pt-2">
                <Button variant="secondary" size="sm" className="w-full">
                  Manage Institution Structure →
                </Button>
              </Link>
            </CardContent>
          </Card>
        </div>
      </main>
    </div>
  );
}
