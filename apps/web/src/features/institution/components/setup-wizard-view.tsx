'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import type {
  InstitutionStructureInput,
  InstitutionType,
  SetupProgress,
  StructureLevel,
} from '@slotly/contracts';
import { CheckCircle2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { FormField, inputClassName } from '@/components/ui/form-field';
import { ProgressBar } from '@/components/ui/progress-bar';
import { StatusChip } from '@/components/ui/status-chip';
import { Stepper, type StepItem } from '@/components/ui/stepper';
import { useToast } from '@/components/ui/toast';
import { apiFetch } from '@/lib/api-client';

interface WizardPayload {
  institution: {
    name: string;
    shortCode: string;
    type: InstitutionType;
    address?: string;
    contactEmail?: string;
    contactPhone?: string;
    website?: string;
  };
  structure: InstitutionStructureInput & { defaultsVersion: number };
  progress: SetupProgress;
}

const TYPES: InstitutionType[] = [
  'University',
  'College',
  'School',
  'Coaching Centre',
  'Sections Only',
  'Custom',
];

export function SetupWizardView() {
  const router = useRouter();
  const { pushToast } = useToast();

  const [step, setStep] = React.useState<1 | 2 | 3 | 4 | 5>(1);
  const [progress, setProgress] = React.useState<SetupProgress>({
    profile: 'IN_PROGRESS',
    structure: 'NOT_STARTED',
    resources: 'NOT_STARTED',
    firstProject: 'NOT_STARTED',
    completedAt: null,
    dismissed: false,
  });

  // Step 1
  const [name, setName] = React.useState('');
  const [shortCode, setShortCode] = React.useState('AIT');
  const [type, setType] = React.useState<InstitutionType>('College');
  const [address, setAddress] = React.useState('');
  const [contactEmail, setContactEmail] = React.useState('');
  const [contactPhone, setContactPhone] = React.useState('');
  const [website, setWebsite] = React.useState('');

  // Step 2
  const [levels, setLevels] = React.useState<StructureLevel[]>([]);
  const [structureData, setStructureData] = React.useState<InstitutionStructureInput | null>(null);

  // Step 3
  const [resourceCounts, setResourceCounts] = React.useState({
    faculty: 0,
    subjects: 0,
    rooms: 0,
  });

  // Step 4
  const [projectName, setProjectName] = React.useState('Autumn 2026 Â· B.Tech CSE');
  const [projectTerm, setProjectTerm] = React.useState('Autumn 2026');
  const [createdProject, setCreatedProject] = React.useState<{ name: string; status: string } | null>(
    null,
  );

  React.useEffect(() => {
    apiFetch<WizardPayload>('/setup/wizard')
      .then((res) => {
        setName(res.institution.name);
        setShortCode(res.institution.shortCode);
        setType(res.institution.type);
        setAddress(res.institution.address ?? '');
        setContactEmail(res.institution.contactEmail ?? '');
        setContactPhone(res.institution.contactPhone ?? '');
        setWebsite(res.institution.website ?? '');
        setLevels(res.structure.levels);
        setStructureData(res.structure);
        setProgress(res.progress);
      })
      .catch(() => undefined);
    apiFetch<{ faculty: number; subjects: number; rooms: number }>('/resources/counts')
      .then(setResourceCounts)
      .catch(() => undefined);
  }, []);

  async function handleTypeChange(nextType: InstitutionType) {
    setType(nextType);
    const preset = await apiFetch<{ levels: StructureLevel[] }>(
      `/structure/preset?type=${encodeURIComponent(nextType)}`,
    );
    setLevels(preset.levels);
  }

  async function saveStep1() {
    const res = await apiFetch<{ progress: SetupProgress }>('/setup/wizard/step-1', {
      method: 'POST',
      body: { name, shortCode, type, address, contactEmail, contactPhone, website },
    });
    setProgress(res.progress);
    pushToast('Institution profile saved', 'success');
    setStep(2);
  }

  async function saveStep2() {
    if (!structureData) return;
    const res = await apiFetch<{ progress: SetupProgress }>('/setup/wizard/step-2', {
      method: 'POST',
      body: {
        type,
        academicYear: structureData.academicYear,
        currentTerm: structureData.currentTerm,
        yearOfStudyLabel: structureData.yearOfStudyLabel,
        semesterLabel: structureData.semesterLabel,
        levels,
        nodes: structureData.nodes,
        timetableDefaults: structureData.timetableDefaults,
      },
    });
    setProgress(res.progress);
    pushToast('Academic structure saved', 'success');
    setStep(3);
  }

  async function completeStep3() {
    const res = await apiFetch<{ progress: SetupProgress }>('/setup/wizard/step-3', {
      method: 'POST',
    });
    setProgress(res.progress);
    setStep(4);
  }

  async function completeStep4() {
    const res = await apiFetch<{
      project: { name: string; status: string };
      progress: SetupProgress;
    }>('/setup/wizard/step-4', {
      method: 'POST',
      body: { name: projectName, term: projectTerm },
    });
    setProgress(res.progress);
    setCreatedProject(res.project);
    setStep(5);
  }

  const mapStepStatus = (s: SetupProgress['profile'], idx: number): StepItem['status'] => {
    if (s === 'DONE') return 'done';
    if (step === idx) return 'in_progress';
    return s === 'IN_PROGRESS' ? 'in_progress' : 'not_started';
  };

  const doneCount = [
    progress.profile,
    progress.structure,
    progress.resources,
    progress.firstProject,
  ].filter((s) => s === 'DONE').length;

  return (
    <div className="min-h-screen">
      <header className="mx-auto flex h-16 max-w-6xl items-center justify-between px-6">
        <Link href="/dashboard" className="text-lg font-bold text-white">
          slot<span className="text-slotly-yellow">ly</span>
        </Link>
        <button
          type="button"
          onClick={() => router.push('/dashboard')}
          className="text-xs text-zinc-400 hover:text-white"
        >
          Leave setup
        </button>
      </header>

      <main className="mx-auto grid max-w-6xl gap-8 px-6 py-8 lg:grid-cols-[260px_1fr]">
        <aside className="space-y-4">
          <Stepper
            eyebrow={`SETUP Â· STEP ${Math.min(step, 4)} OF 4`}
            steps={[
              { id: '1', title: 'Institution profile', status: mapStepStatus(progress.profile, 1) },
              {
                id: '2',
                title: 'Academic structure',
                status: mapStepStatus(progress.structure, 2),
              },
              { id: '3', title: 'Resources', status: mapStepStatus(progress.resources, 3) },
              {
                id: '4',
                title: 'First timetable project',
                status: mapStepStatus(progress.firstProject, 4),
              },
            ]}
          />
          <ProgressBar value={Math.round((doneCount / 4) * 100)} />
          <p className="text-xs text-zinc-500">
            Saved automatically. Leave any time and continue later.
          </p>
        </aside>

        <Card>
          <CardContent className="space-y-6 p-8">
            {step === 1 && (
              <>
                <div>
                  <h1 className="text-2xl font-semibold text-zinc-100">Create your institution</h1>
                  <p className="mt-1 text-sm text-zinc-400">
                    These details identify your institution and appear on exported timetables.
                  </p>
                </div>
                <div className="grid gap-4 sm:grid-cols-3">
                  <FormField id="wiz-name" label="INSTITUTION NAME" className="sm:col-span-2">
                    <input
                      id="wiz-name"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      className={inputClassName}
                    />
                  </FormField>
                  <FormField id="wiz-code" label="SHORT CODE">
                    <input
                      id="wiz-code"
                      value={shortCode}
                      onChange={(e) => setShortCode(e.target.value)}
                      className={inputClassName}
                    />
                  </FormField>
                </div>
                <div className="space-y-2">
                  <p className="mono-label">INSTITUTION TYPE</p>
                  <div className="flex flex-wrap gap-2">
                    {TYPES.map((t) => (
                      <Button
                        key={t}
                        size="sm"
                        variant={type === t ? 'primary' : 'secondary'}
                        onClick={() => void handleTypeChange(t)}
                      >
                        {t}
                      </Button>
                    ))}
                  </div>
                </div>
                <FormField id="wiz-addr" label="ADDRESS">
                  <input
                    id="wiz-addr"
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    placeholder="Kakinada, Andhra Pradesh"
                    className={inputClassName}
                  />
                </FormField>
                <div className="grid gap-4 sm:grid-cols-3">
                  <FormField id="wiz-email" label="CONTACT EMAIL">
                    <input
                      id="wiz-email"
                      value={contactEmail}
                      onChange={(e) => setContactEmail(e.target.value)}
                      className={inputClassName}
                    />
                  </FormField>
                  <FormField id="wiz-phone" label="CONTACT PHONE">
                    <input
                      id="wiz-phone"
                      value={contactPhone}
                      onChange={(e) => setContactPhone(e.target.value)}
                      className={inputClassName}
                    />
                  </FormField>
                  <FormField id="wiz-web" label="WEBSITE" optional>
                    <input
                      id="wiz-web"
                      value={website}
                      onChange={(e) => setWebsite(e.target.value)}
                      className={inputClassName}
                    />
                  </FormField>
                </div>
                <div className="flex justify-between pt-2">
                  <Button variant="ghost" onClick={() => router.push('/dashboard')}>
                    Save and finish later
                  </Button>
                  <Button variant="primary" onClick={() => void saveStep1()}>
                    Continue
                  </Button>
                </div>
              </>
            )}

            {step === 2 && (
              <>
                <div>
                  <h1 className="text-2xl font-semibold text-zinc-100">
                    Configure your academic structure
                  </h1>
                  <p className="mt-1 text-sm text-zinc-400">
                    Preset for <span className="text-zinc-100">{type}</span>. You can customize
                    every level in Institution Structure.
                  </p>
                </div>

                <div className="grid gap-6 md:grid-cols-2">
                  <div className="space-y-2">
                    <p className="mono-label">HIERARCHY LEVELS</p>
                    {levels.map((lvl, idx) => (
                      <div
                        key={lvl.key}
                        className="flex items-center justify-between rounded-lg border border-white/10 px-3 py-2 text-sm"
                      >
                        <span className="text-zinc-200">{lvl.label}</span>
                        <div className="flex items-center gap-2">
                          <span className="mono-label">
                            {lvl.required ? 'REQUIRED' : 'OPTIONAL'}
                          </span>
                          {!lvl.required ? (
                            <input
                              type="checkbox"
                              checked={lvl.enabled}
                              onChange={(e) =>
                                setLevels((prev) =>
                                  prev.map((x, i) =>
                                    i === idx ? { ...x, enabled: e.target.checked } : x,
                                  ),
                                )
                              }
                              className="h-4 w-4 accent-yellow-400"
                            />
                          ) : null}
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="rounded-xl border border-white/10 bg-zinc-950/60 p-4 space-y-2">
                    <p className="mono-label">STRUCTURE PREVIEW</p>
                    {levels
                      .filter((l) => l.enabled)
                      .map((l, idx) => (
                        <div
                          key={l.key}
                          style={{ paddingLeft: `${idx * 12}px` }}
                          className="flex items-center justify-between py-1 text-sm text-zinc-200"
                        >
                          <span>{l.key === 'institution' ? name : l.label}</span>
                          <span className="mono-label">
                            {l.required ? 'REQUIRED' : 'OPTIONAL'}
                          </span>
                        </div>
                      ))}
                  </div>
                </div>

                <div className="flex justify-between pt-2">
                  <Button variant="secondary" onClick={() => setStep(1)}>
                    Back
                  </Button>
                  <Button variant="primary" onClick={() => void saveStep2()}>
                    Continue
                  </Button>
                </div>
              </>
            )}

            {step === 3 && (
              <>
                <div>
                  <h1 className="text-2xl font-semibold text-zinc-100">Add your resources</h1>
                  <p className="mt-1 text-sm text-zinc-400">
                    Faculty, subjects, and rooms power your Blueprints. You can add them now or
                    skip and add them in Phase 3 Resource Library.
                  </p>
                </div>
                <div className="grid gap-4 sm:grid-cols-3">
                  {[
                    { label: `Faculty (${resourceCounts.faculty})`, kind: 'faculty' },
                    { label: `Subjects (${resourceCounts.subjects})`, kind: 'subject' },
                    { label: `Rooms (${resourceCounts.rooms})`, kind: 'room' },
                  ].map((item) => (
                    <div
                      key={item.kind}
                      className="rounded-xl border border-white/10 bg-zinc-950/50 p-4 space-y-3"
                    >
                      <div className="text-sm font-medium text-zinc-100">{item.label}</div>
                      <div className="flex flex-wrap gap-2">
                        <Link href={`/resources/new?kind=${item.kind}`}>
                          <Button size="sm" variant="secondary">
                            Add manually
                          </Button>
                        </Link>
                        <Link href="/resources/import">
                          <Button size="sm" variant="ghost">
                            Import CSV
                          </Button>
                        </Link>
                      </div>
                    </div>
                  ))}
                </div>
                <div className="flex justify-between pt-2">
                  <Button variant="secondary" onClick={() => setStep(2)}>
                    Back
                  </Button>
                  <div className="flex gap-2">
                    <Button variant="ghost" onClick={() => void completeStep3()}>
                      Skip for now
                    </Button>
                    <Button variant="primary" onClick={() => void completeStep3()}>
                      Continue
                    </Button>
                  </div>
                </div>
              </>
            )}

            {step === 4 && (
              <>
                <div>
                  <h1 className="text-2xl font-semibold text-zinc-100">
                    Create your first timetable project
                  </h1>
                  <p className="mt-1 text-sm text-zinc-400">
                    Starts as a Draft and inherits your Institution Structure defaults.
                  </p>
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <FormField id="proj-name" label="PROJECT NAME">
                    <input
                      id="proj-name"
                      value={projectName}
                      onChange={(e) => setProjectName(e.target.value)}
                      className={inputClassName}
                    />
                  </FormField>
                  <FormField id="proj-term" label="ACADEMIC TERM">
                    <input
                      id="proj-term"
                      value={projectTerm}
                      onChange={(e) => setProjectTerm(e.target.value)}
                      className={inputClassName}
                    />
                  </FormField>
                </div>
                <div className="flex justify-between pt-2">
                  <Button variant="secondary" onClick={() => setStep(3)}>
                    Back
                  </Button>
                  <Button variant="primary" onClick={() => void completeStep4()}>
                    Create project
                  </Button>
                </div>
              </>
            )}

            {step === 5 && (
              <div className="space-y-4 py-6 text-center">
                <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-400" />
                <div className="flex justify-center">
                  <StatusChip tone="neutral" label="Status Â· Draft" />
                </div>
                <h1 className="text-2xl font-semibold text-zinc-100">
                  {createdProject?.name ?? projectName} is created
                </h1>
                <p className="text-sm text-zinc-400">
                  Your institution setup is complete. Open your Designer dashboard to continue.
                </p>
                <Button variant="primary" onClick={() => router.push('/dashboard')}>
                  Go to Dashboard
                </Button>
              </div>
            )}
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
