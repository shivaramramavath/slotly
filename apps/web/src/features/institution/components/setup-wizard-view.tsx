'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type {
  InstitutionStructureInput,
  InstitutionType,
  SetupProgress,
  StructureLevel,
  WizardDraftSave,
  WizardStep1Submit,
} from '@slotly/contracts';
import { AlertCircle, CheckCircle2, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { FormField, inputClassName } from '@/components/ui/form-field';
import { ProgressBar } from '@/components/ui/progress-bar';
import { StatusChip } from '@/components/ui/status-chip';
import { Stepper, type StepItem } from '@/components/ui/stepper';
import { ApiClientError } from '@/lib/api-client';
import { notifyError, notifySuccess } from '@/shared/ui/sonner-toast';
import {
  fetchResourceCounts,
  fetchStructurePreset,
  fetchWizardState,
  saveWizardDraft,
  submitWizardStep1,
  submitWizardStep2,
  submitWizardStep3,
  submitWizardStep4,
  wizardQueryKeys,
  type WizardPayload,
} from '../api/wizard.api';
import { deriveInitialWizardStep } from '../model/wizard-helpers';
import { WizardAutosaveIndicator, type AutosaveState } from './wizard-autosave-indicator';
import { WizardStep1Form } from './wizard-step1-form';

export function SetupWizardView() {
  const router = useRouter();
  const queryClient = useQueryClient();

  const wizardQuery = useQuery({
    queryKey: wizardQueryKeys.wizard,
    queryFn: fetchWizardState,
  });

  const countsQuery = useQuery({
    queryKey: wizardQueryKeys.resourceCounts,
    queryFn: fetchResourceCounts,
  });

  const [step, setStep] = React.useState<1 | 2 | 3 | 4 | 5>(1);
  const [initialized, setInitialized] = React.useState(false);
  const [version, setVersion] = React.useState<number>(1);
  const [selectedType, setSelectedType] = React.useState<InstitutionType>('College');
  const [levels, setLevels] = React.useState<StructureLevel[]>([]);
  const [structureData, setStructureData] = React.useState<InstitutionStructureInput | null>(null);
  const [projectName, setProjectName] = React.useState('');
  const [projectTerm, setProjectTerm] = React.useState('');
  const [createdProject, setCreatedProject] = React.useState<{ name: string; status: string } | null>(
    null,
  );
  const [autosave, setAutosave] = React.useState<AutosaveState>('idle');
  const [hasUnsavedChanges, setHasUnsavedChanges] = React.useState(false);
  const [leavePromptOpen, setLeavePromptOpen] = React.useState(false);
  const [stepBusy, setStepBusy] = React.useState(false);

  const pendingDraftRef = React.useRef<WizardDraftSave | null>(null);
  const debounceTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const retryTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const retryCountRef = React.useRef(0);
  const versionRef = React.useRef(version);
  versionRef.current = version;

  // Hydrate wizard state once from server
  React.useEffect(() => {
    const data = wizardQuery.data;
    if (!data || initialized) return;
    setVersion(data.version ?? 1);
    setSelectedType(data.institution.type ?? 'College');
    setLevels(data.structure.levels);
    setStructureData(data.structure);
    const step4Draft = (data.progress.draft?.['step4'] as { name?: string; term?: string } | undefined) ?? {};
    setProjectName(step4Draft.name ?? '');
    setProjectTerm(step4Draft.term ?? data.structure.currentTerm ?? '');
    setStep(deriveInitialWizardStep(data.progress));
    setInitialized(true);
  }, [wizardQuery.data, initialized]);

  // Flush queued draft when browser comes back online
  const flushDraft = React.useCallback(
    async (draft: WizardDraftSave) => {
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        pendingDraftRef.current = draft;
        setAutosave('offline');
        return;
      }
      setAutosave('saving');
      try {
        const res = await saveWizardDraft({ ...draft, expectedVersion: versionRef.current });
        versionRef.current = res.version;
        setVersion(res.version);
        setAutosave('saved');
        setHasUnsavedChanges(false);
        pendingDraftRef.current = null;
        retryCountRef.current = 0;
        queryClient.setQueryData<WizardPayload>(wizardQueryKeys.wizard, (prev) =>
          prev ? { ...prev, progress: res.progress, version: res.version } : prev,
        );
      } catch (err) {
        if (err instanceof ApiClientError && err.code === 'REVISION_CONFLICT') {
          setAutosave('error');
          notifyError('Setup was updated in another tab. Refreshing latest draft.', err.requestId);
          void queryClient.invalidateQueries({ queryKey: wizardQueryKeys.wizard });
          return;
        }
        pendingDraftRef.current = draft;
        setAutosave('error');
        const delay = Math.min(15000, 1500 * Math.pow(2, retryCountRef.current));
        retryCountRef.current += 1;
        if (retryTimerRef.current) clearTimeout(retryTimerRef.current);
        retryTimerRef.current = setTimeout(() => {
          if (pendingDraftRef.current) void flushDraft(pendingDraftRef.current);
        }, delay);
      }
    },
    [queryClient],
  );

  React.useEffect(() => {
    const onOnline = () => {
      if (pendingDraftRef.current) {
        void flushDraft(pendingDraftRef.current);
      }
    };
    window.addEventListener('online', onOnline);
    return () => {
      window.removeEventListener('online', onOnline);
      if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
      if (retryTimerRef.current) clearTimeout(retryTimerRef.current);
    };
  }, [flushDraft]);

  // Warn before closing tab with unsaved changes
  React.useEffect(() => {
    if (!hasUnsavedChanges) return;
    const handler = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [hasUnsavedChanges]);

  const queueDraftSave = React.useCallback(
    (step1Values: Partial<WizardStep1Submit>) => {
      setHasUnsavedChanges(true);
      const draft: WizardDraftSave = {
        currentStep: 1,
        step1: {
          name: step1Values.name,
          shortCode: step1Values.shortCode,
          type: step1Values.type,
          address: step1Values.address,
          city: step1Values.city,
          state: step1Values.state,
          postalCode: step1Values.postalCode,
          country: step1Values.country,
          contactEmail: step1Values.contactEmail,
          contactPhone: step1Values.contactPhone,
          website: step1Values.website,
        },
      };
      pendingDraftRef.current = draft;
      if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = setTimeout(() => {
        void flushDraft(draft);
      }, 900);
    },
    [flushDraft],
  );

  async function handleTypePreviewChange(nextType: InstitutionType) {
    setSelectedType(nextType);
    try {
      const preset = await fetchStructurePreset(nextType);
      setLevels(preset.levels);
    } catch {
      // Keep current levels if preset lookup fails transiently
    }
  }

  async function handleSubmitStep1(values: WizardStep1Submit) {
    if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
    try {
      const res = await submitWizardStep1(values);
      versionRef.current = res.version;
      setVersion(res.version);
      setHasUnsavedChanges(false);
      setAutosave('saved');
      queryClient.setQueryData<WizardPayload>(wizardQueryKeys.wizard, (prev) =>
        prev
          ? {
              ...prev,
              institution: res.institution,
              progress: res.progress,
              version: res.version,
            }
          : prev,
      );
      notifySuccess('Institution profile saved');
      setStep(2);
    } catch (err) {
      if (err instanceof ApiClientError) {
        notifyError(err.message, err.requestId);
      } else {
        notifyError('Failed to save institution profile');
      }
      throw err;
    }
  }

  async function handleSaveAndFinishLater(values: Partial<WizardStep1Submit>) {
    if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
    try {
      await flushDraft({
        currentStep: Math.min(step, 4),
        step1: values,
      });
      notifySuccess('Draft saved. You can resume setup any time from your dashboard.');
      router.push('/dashboard');
    } catch (err) {
      notifyError(
        err instanceof ApiClientError ? err.message : 'Could not save draft before leaving.',
        err instanceof ApiClientError ? err.requestId : undefined,
      );
    }
  }

  async function handleLeaveSetupClick() {
    if (hasUnsavedChanges) {
      setLeavePromptOpen(true);
      return;
    }
    router.push('/dashboard');
  }

  async function handleSaveStep2() {
    if (!structureData) return;
    setStepBusy(true);
    try {
      const res = await submitWizardStep2({
        type: selectedType,
        academicYear: structureData.academicYear,
        currentTerm: structureData.currentTerm,
        yearOfStudyLabel: structureData.yearOfStudyLabel,
        semesterLabel: structureData.semesterLabel,
        levels,
        nodes: structureData.nodes,
        timetableDefaults: structureData.timetableDefaults,
      });
      queryClient.setQueryData<WizardPayload>(wizardQueryKeys.wizard, (prev) =>
        prev ? { ...prev, progress: res.progress } : prev,
      );
      notifySuccess('Academic structure saved');
      setStep(3);
    } catch (err) {
      notifyError(
        err instanceof ApiClientError ? err.message : 'Unable to save structure.',
        err instanceof ApiClientError ? err.requestId : undefined,
      );
    } finally {
      setStepBusy(false);
    }
  }

  async function handleCompleteStep3() {
    setStepBusy(true);
    try {
      const res = await submitWizardStep3();
      queryClient.setQueryData<WizardPayload>(wizardQueryKeys.wizard, (prev) =>
        prev ? { ...prev, progress: res.progress } : prev,
      );
      setStep(4);
    } catch (err) {
      notifyError(
        err instanceof ApiClientError ? err.message : 'Unable to advance to Step 4.',
        err instanceof ApiClientError ? err.requestId : undefined,
      );
    } finally {
      setStepBusy(false);
    }
  }

  async function handleCompleteStep4() {
    if (!projectName.trim() || !projectTerm.trim()) {
      notifyError('Enter both a project name and an academic term.');
      return;
    }
    setStepBusy(true);
    try {
      const res = await submitWizardStep4({
        name: projectName.trim(),
        term: projectTerm.trim(),
      });
      setCreatedProject(res.project);
      queryClient.setQueryData<WizardPayload>(wizardQueryKeys.wizard, (prev) =>
        prev ? { ...prev, progress: res.progress } : prev,
      );
      notifySuccess('Institution setup complete');
      setStep(5);
    } catch (err) {
      notifyError(
        err instanceof ApiClientError ? err.message : 'Unable to create project.',
        err instanceof ApiClientError ? err.requestId : undefined,
      );
    } finally {
      setStepBusy(false);
    }
  }

  if (wizardQuery.isLoading) {
    return (
      <div className="mx-auto max-w-6xl space-y-6 px-6 py-12">
        <div className="h-6 w-40 animate-pulse rounded bg-white/10" />
        <div className="grid gap-8 lg:grid-cols-[290px_1fr]">
          <div className="space-y-3">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-[68px] animate-pulse rounded-xl bg-white/5" />
            ))}
          </div>
          <div className="h-[520px] animate-pulse rounded-xl border border-white/10 bg-white/[0.03]" />
        </div>
      </div>
    );
  }

  if (wizardQuery.isError || !wizardQuery.data) {
    const err = wizardQuery.error;
    const msg =
      err instanceof ApiClientError ? err.message : 'Unable to load setup wizard state.';
    return (
      <div className="mx-auto max-w-lg px-6 py-20 text-center">
        <AlertCircle className="mx-auto h-10 w-10 text-red-400" aria-hidden="true" />
        <h1 className="mt-4 text-xl font-semibold text-zinc-100">Could not load setup wizard</h1>
        <p className="mt-2 text-sm text-zinc-400">{msg}</p>
        <div className="mt-6 flex justify-center gap-3">
          <Button variant="secondary" onClick={() => router.push('/dashboard')}>
            Back to dashboard
          </Button>
          <Button variant="primary" onClick={() => void wizardQuery.refetch()}>
            Retry
          </Button>
        </div>
      </div>
    );
  }

  const { institution, progress } = wizardQuery.data;
  const step1Draft = (progress.draft?.['step1'] as Partial<WizardStep1Submit> | undefined) ?? {};
  const step1InitialValues: WizardStep1Submit = {
    name: step1Draft.name ?? institution.name ?? '',
    shortCode: step1Draft.shortCode ?? institution.shortCode ?? '',
    type: step1Draft.type ?? institution.type ?? 'College',
    address: step1Draft.address ?? institution.address ?? '',
    city: step1Draft.city ?? institution.city ?? '',
    state: step1Draft.state ?? institution.state ?? '',
    postalCode: step1Draft.postalCode ?? institution.postalCode ?? '',
    country: step1Draft.country ?? institution.country ?? '',
    contactEmail: step1Draft.contactEmail ?? institution.contactEmail ?? '',
    contactPhone: step1Draft.contactPhone ?? institution.contactPhone ?? '',
    website: step1Draft.website ?? institution.website ?? '',
    expectedVersion: version,
  };

  const doneCount = [
    progress.profile,
    progress.structure,
    progress.resources,
    progress.firstProject,
  ].filter((s) => s === 'DONE').length;

  const isUnlocked = (targetStep: 1 | 2 | 3 | 4): boolean => {
    if (targetStep === 1) return true;
    if (targetStep === 2) return progress.profile === 'DONE';
    if (targetStep === 3) return progress.profile === 'DONE' && progress.structure === 'DONE';
    return (
      progress.profile === 'DONE' &&
      progress.structure === 'DONE' &&
      progress.resources === 'DONE'
    );
  };

  const mapStepStatus = (
    s: SetupProgress['profile'],
    idx: 1 | 2 | 3 | 4,
  ): StepItem['status'] => {
    if (s === 'DONE') return 'done';
    if (!isUnlocked(idx)) return 'locked';
    if (step === idx || s === 'IN_PROGRESS') return 'in_progress';
    return 'not_started';
  };

  const steps: StepItem[] = [
    {
      id: '1',
      stepNumber: 1,
      title: 'Institution profile',
      description: 'Identity, type & contact info',
      status: mapStepStatus(progress.profile, 1),
      active: step === 1,
      onClick: () => setStep(1),
    },
    {
      id: '2',
      stepNumber: 2,
      title: 'Academic structure',
      description: 'Hierarchy levels & defaults',
      status: mapStepStatus(progress.structure, 2),
      active: step === 2,
      lockedReason: 'Complete Step 1 (Institution profile) to unlock',
      onClick: isUnlocked(2) ? () => setStep(2) : undefined,
    },
    {
      id: '3',
      stepNumber: 3,
      title: 'Resources',
      description: 'Faculty, subjects & rooms',
      status: mapStepStatus(progress.resources, 3),
      active: step === 3,
      lockedReason: 'Complete Step 2 (Academic structure) to unlock',
      onClick: isUnlocked(3) ? () => setStep(3) : undefined,
    },
    {
      id: '4',
      stepNumber: 4,
      title: 'First timetable project',
      description: 'Name & academic term',
      status: mapStepStatus(progress.firstProject, 4),
      active: step === 4,
      lockedReason: 'Complete or skip Step 3 (Resources) to unlock',
      onClick: isUnlocked(4) ? () => setStep(4) : undefined,
    },
  ];

  const resourceCounts = countsQuery.data ?? { faculty: 0, subjects: 0, rooms: 0 };

  return (
    <div className="min-h-screen">
      <header className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
        <Link href="/dashboard" className="text-lg font-bold text-white">
          slot<span className="text-slotly-yellow">ly</span>
        </Link>
        <button
          type="button"
          onClick={() => void handleLeaveSetupClick()}
          className="rounded-md px-2.5 py-1.5 text-xs text-zinc-300 hover:bg-white/5 hover:text-white focus:outline-none focus:ring-2 focus:ring-yellow-400/40"
        >
          Leave setup
        </button>
      </header>

      {leavePromptOpen ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="leave-setup-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
        >
          <div className="w-full max-w-md space-y-4 rounded-xl border border-white/15 bg-slotly-surface p-6">
            <h2 id="leave-setup-title" className="text-lg font-semibold text-zinc-100">
              Leave institution setup?
            </h2>
            <p className="text-sm text-zinc-400">
              You have unsaved changes. Save your draft so you can resume right where you left off.
            </p>
            <div className="flex flex-wrap justify-end gap-2">
              <Button variant="ghost" onClick={() => setLeavePromptOpen(false)}>
                Stay
              </Button>
              <Button
                variant="secondary"
                onClick={() => {
                  setHasUnsavedChanges(false);
                  setLeavePromptOpen(false);
                  router.push('/dashboard');
                }}
              >
                Discard &amp; leave
              </Button>
              <Button
                variant="primary"
                onClick={async () => {
                  if (pendingDraftRef.current) {
                    await flushDraft(pendingDraftRef.current);
                  }
                  setLeavePromptOpen(false);
                  router.push('/dashboard');
                }}
              >
                Save &amp; leave
              </Button>
            </div>
          </div>
        </div>
      ) : null}

      <main className="mx-auto grid max-w-6xl gap-8 px-4 py-6 sm:px-6 lg:grid-cols-[290px_1fr] lg:py-8">
        {/* Compact mobile/tablet indicator */}
        <div className="space-y-3 lg:hidden">
          <div className="flex items-center justify-between">
            <p className="mono-label text-zinc-300">SETUP · STEP {Math.min(step, 4)} OF 4</p>
            <span className="font-mono text-xs text-zinc-400">{doneCount} of 4 done</span>
          </div>
          <ProgressBar value={Math.round((doneCount / 4) * 100)} />
          <WizardAutosaveIndicator
            state={autosave}
            onRetry={() => {
              if (pendingDraftRef.current) void flushDraft(pendingDraftRef.current);
            }}
          />
        </div>

        {/* Desktop sidebar */}
        <aside className="hidden space-y-4 lg:block">
          <Stepper eyebrow={`SETUP · STEP ${Math.min(step, 4)} OF 4`} steps={steps} />
          <ProgressBar
            label="PROGRESS"
            rightText={`${doneCount} of 4 steps`}
            value={Math.round((doneCount / 4) * 100)}
          />
          <WizardAutosaveIndicator
            state={autosave}
            onRetry={() => {
              if (pendingDraftRef.current) void flushDraft(pendingDraftRef.current);
            }}
          />
        </aside>

        <Card>
          <CardContent className="space-y-6 p-6 sm:p-8">
            {step === 1 && (
              <WizardStep1Form
                initialValues={step1InitialValues}
                timezone={institution.timezone}
                expectedVersion={version}
                onDraftChange={queueDraftSave}
                onTypePreviewChange={(t) => void handleTypePreviewChange(t)}
                onSubmitStep1={handleSubmitStep1}
                onSaveAndFinishLater={handleSaveAndFinishLater}
              />
            )}

            {step === 2 && (
              <>
                <div>
                  <h1 className="text-2xl font-semibold text-zinc-100">
                    Configure your academic structure
                  </h1>
                  <p className="mt-1 text-sm text-zinc-400">
                    Preset for <span className="text-zinc-100">{selectedType}</span>. You can
                    customize every level in Institution Structure.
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
                              aria-label={`Enable ${lvl.label} level`}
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

                  <div className="space-y-2 rounded-xl border border-white/10 bg-zinc-950/60 p-4">
                    <p className="mono-label">STRUCTURE PREVIEW</p>
                    {levels
                      .filter((l) => l.enabled)
                      .map((l, idx) => (
                        <div
                          key={l.key}
                          style={{ paddingLeft: `${idx * 12}px` }}
                          className="flex items-center justify-between py-1 text-sm text-zinc-200"
                        >
                          <span>{l.key === 'institution' ? step1InitialValues.name : l.label}</span>
                          <span className="mono-label">
                            {l.required ? 'REQUIRED' : 'OPTIONAL'}
                          </span>
                        </div>
                      ))}
                  </div>
                </div>

                <div className="flex justify-between pt-2">
                  <Button variant="secondary" disabled={stepBusy} onClick={() => setStep(1)}>
                    Back
                  </Button>
                  <Button variant="primary" disabled={stepBusy} onClick={() => void handleSaveStep2()}>
                    {stepBusy ? (
                      <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    ) : (
                      'Continue'
                    )}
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
                    skip and add them in the Resource Library.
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
                      className="space-y-3 rounded-xl border border-white/10 bg-zinc-950/50 p-4"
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
                  <Button variant="secondary" disabled={stepBusy} onClick={() => setStep(2)}>
                    Back
                  </Button>
                  <div className="flex gap-2">
                    <Button
                      variant="ghost"
                      disabled={stepBusy}
                      onClick={() => void handleCompleteStep3()}
                    >
                      Skip for now
                    </Button>
                    <Button
                      variant="primary"
                      disabled={stepBusy}
                      onClick={() => void handleCompleteStep3()}
                    >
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
                  <FormField id="proj-name" label="PROJECT NAME" required>
                    <input
                      id="proj-name"
                      value={projectName}
                      placeholder="e.g. Autumn 2026 Timetable"
                      onChange={(e) => setProjectName(e.target.value)}
                      className={inputClassName}
                    />
                  </FormField>
                  <FormField id="proj-term" label="ACADEMIC TERM" required>
                    <input
                      id="proj-term"
                      value={projectTerm}
                      placeholder="e.g. Autumn 2026"
                      onChange={(e) => setProjectTerm(e.target.value)}
                      className={inputClassName}
                    />
                  </FormField>
                </div>
                <div className="flex justify-between pt-2">
                  <Button variant="secondary" disabled={stepBusy} onClick={() => setStep(3)}>
                    Back
                  </Button>
                  <Button
                    variant="primary"
                    disabled={stepBusy}
                    onClick={() => void handleCompleteStep4()}
                  >
                    {stepBusy ? 'Creating...' : 'Create project'}
                  </Button>
                </div>
              </>
            )}

            {step === 5 && (
              <div className="space-y-4 py-6 text-center">
                <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-400" aria-hidden="true" />
                <div className="flex justify-center">
                  <StatusChip tone="neutral" label="Status · Draft" />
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
