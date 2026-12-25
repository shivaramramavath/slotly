'use client';

import * as React from 'react';
import Link from 'next/link';
import { zodResolver } from '@hookform/resolvers/zod';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Sparkles } from 'lucide-react';
import { Controller, useForm } from 'react-hook-form';
import {
  CreateFacultySchema,
  formatPeriodsToHours,
  type CreateFacultyInput,
  type QualifiedSubjectSummary,
} from '@slotly/contracts';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { FormField, inputClassName } from '@/components/ui/form-field';
import { ApiClientError } from '@/shared/api/api-client';
import { Combobox } from '@/shared/ui/combobox';
import { FormActionBar } from '@/shared/ui/form-action-bar';
import {
  FormCol,
  FormGrid,
  FormSection,
  InlineActionInput,
  NumberStepper,
  StatusBanner,
  type SectionStatus,
} from '@/shared/ui/form-section';
import type { CompletenessItem, SectionNavItem } from '@/shared/ui/section-nav';
import { Skeleton } from '@/shared/ui/skeleton';
import { notifyError, notifySuccess } from '@/shared/ui/sonner-toast';
import {
  checkFacultyId,
  createFaculty,
  fetchInstitutionStructureSummary,
  fetchNextFacultyId,
  fetchResourcesPaged,
  resourcesQueryKeys,
} from '../api/resources.api';
import { AvailabilityMatrixEditor } from './availability-matrix-editor';
import { FacultySummaryCard } from './faculty-summary-card';
import { ResourceFormLayout, type ErrorSummaryItem } from './resource-form-layout';
import { SubjectQualificationsPicker } from './subject-qualifications-picker';

const DEFAULT_DESIGNATIONS = [
  'Professor',
  'Associate Professor',
  'Assistant Professor',
  'Senior Lecturer',
  'Lecturer',
  'Lab Instructor',
  'Visiting Faculty',
];

const COUNTRY_CODES = [
  { value: '+91', label: '+91 (IN)' },
  { value: '+1', label: '+1 (US/CA)' },
  { value: '+44', label: '+44 (UK)' },
  { value: '+61', label: '+61 (AU)' },
  { value: '+65', label: '+65 (SG)' },
  { value: '+971', label: '+971 (AE)' },
];

const DRAFT_KEY = 'slotly:draft:resource:faculty';
const DESIGNATIONS_KEY = 'slotly:designations';

interface FacultyFormProps {
  onSuccess: () => void;
  onCancel: () => void;
  onKindChange?: (next: 'faculty' | 'subject' | 'room') => void;
  onDirtyChange?: (dirty: boolean) => void;
}

export function FacultyForm({
  onSuccess,
  onCancel,
  onKindChange,
  onDirtyChange,
}: FacultyFormProps) {
  const queryClient = useQueryClient();
  const [saveAndAnother, setSaveAndAnother] = React.useState(false);
  const [cancelConfirmOpen, setCancelConfirmOpen] = React.useState(false);
  const [draftSavedAt, setDraftSavedAt] = React.useState<string | null>(null);
  const [hasStoredDraft, setHasStoredDraft] = React.useState(false);
  const [countryCode, setCountryCode] = React.useState('+91');
  const [customDesignations, setCustomDesignations] = React.useState<string[]>(() => {
    if (typeof window === 'undefined') return [];
    try {
      const raw = localStorage.getItem(DESIGNATIONS_KEY);
      return raw ? (JSON.parse(raw) as string[]) : [];
    } catch {
      return [];
    }
  });
  const [idCheckState, setIdCheckState] = React.useState<{
    checking: boolean;
    available: boolean;
    usedByName?: string;
  }>({ checking: false, available: true });
  const [formError, setFormError] = React.useState<string | null>(null);
  const [errorSummary, setErrorSummary] = React.useState<ErrorSummaryItem[]>([]);

  const structureQuery = useQuery({
    queryKey: ['institution', 'structure-summary'],
    queryFn: fetchInstitutionStructureSummary,
  });

  const facultyRoomsQuery = useQuery({
    queryKey: resourcesQueryKeys.list('room', { type: 'faculty_room', limit: 100 }),
    queryFn: () => fetchResourcesPaged('room', { type: 'faculty_room', limit: 100 }),
  });

  const {
    register,
    control,
    handleSubmit,
    watch,
    setValue,
    setFocus,
    reset,
    formState: { errors, isSubmitting, isDirty },
  } = useForm({
    resolver: zodResolver(CreateFacultySchema),
    defaultValues: {
      facultyId: '',
      name: '',
      email: '',
      phone: '',
      department: '',
      designation: '',
      facultyRoom: '',
      qualifiedSubjectIds: [] as string[],
      workload: {
        minPeriods: undefined as number | undefined,
        maxPeriods: 20,
        maxConsecutive: 4 as number | undefined,
      },
      unavailableCells: [] as Array<{ day: string; slotId: string }>,
      sendInvite: false,
    },
  });

  React.useEffect(() => {
    onDirtyChange?.(isDirty);
  }, [isDirty, onDirtyChange]);

  // Detect saved draft on mount
  React.useEffect(() => {
    try {
      if (localStorage.getItem(DRAFT_KEY)) {
        setHasStoredDraft(true);
      }
    } catch {
      // Ignore storage failures
    }
  }, []);

  const allValues = watch();

  // Autosave dirty form to localStorage
  React.useEffect(() => {
    if (!isDirty) return;
    const timer = setTimeout(() => {
      try {
        localStorage.setItem(DRAFT_KEY, JSON.stringify(allValues));
        setDraftSavedAt(
          new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
        );
      } catch {
        // Ignore storage failures
      }
    }, 800);
    return () => clearTimeout(timer);
  }, [allValues, isDirty]);

  const watchedFacultyId = watch('facultyId');
  const watchedName = watch('name');
  const watchedDept = watch('department');
  const watchedDesignation = watch('designation');
  const watchedEmail = watch('email');
  const watchedQualified = watch('qualifiedSubjectIds') ?? [];
  const watchedMinPeriods = watch('workload.minPeriods');
  const watchedMaxPeriods = watch('workload.maxPeriods') ?? 20;
  const watchedUnavailable = watch('unavailableCells') ?? [];
  const watchedSendInvite = Boolean(watch('sendInvite'));

  // Debounced live faculty ID uniqueness check
  React.useEffect(() => {
    const trimmed = watchedFacultyId?.trim() ?? '';
    if (trimmed.length < 2) {
      setIdCheckState({ checking: false, available: true });
      return;
    }
    let active = true;
    setIdCheckState((prev) => ({ ...prev, checking: true }));
    const timer = setTimeout(() => {
      void checkFacultyId(trimmed)
        .then((res) => {
          if (!active) return;
          setIdCheckState({
            checking: false,
            available: res.available,
            usedByName: res.usedByName,
          });
        })
        .catch(() => {
          if (!active) return;
          setIdCheckState({ checking: false, available: true });
        });
    }, 300);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [watchedFacultyId]);

  function restoreDraft() {
    try {
      const raw = localStorage.getItem(DRAFT_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as Partial<CreateFacultyInput>;
      reset({
        facultyId: parsed.facultyId ?? '',
        name: parsed.name ?? '',
        email: parsed.email ?? '',
        phone: parsed.phone ?? '',
        department: parsed.department ?? '',
        designation: parsed.designation ?? '',
        facultyRoom: parsed.facultyRoom ?? '',
        qualifiedSubjectIds: parsed.qualifiedSubjectIds ?? [],
        workload: parsed.workload ?? { minPeriods: undefined, maxPeriods: 20, maxConsecutive: 4 },
        unavailableCells: parsed.unavailableCells ?? [],
        sendInvite: Boolean(parsed.sendInvite),
      });
      setHasStoredDraft(false);
      notifySuccess('Restored saved draft');
    } catch {
      setHasStoredDraft(false);
    }
  }

  function discardDraft() {
    try {
      localStorage.removeItem(DRAFT_KEY);
    } catch {
      // ignore
    }
    setHasStoredDraft(false);
  }

  async function handleSuggestId() {
    try {
      const res = await fetchNextFacultyId();
      setValue('facultyId', res.suggestedId, { shouldDirty: true, shouldValidate: true });
    } catch {
      notifyError('Unable to suggest next faculty ID');
    }
  }

  function handleAddDesignation(rawLabel: string) {
    const clean = rawLabel.trim();
    if (!clean) return;
    if (!DEFAULT_DESIGNATIONS.includes(clean) && !customDesignations.includes(clean)) {
      const next = [...customDesignations, clean];
      setCustomDesignations(next);
      try {
        localStorage.setItem(DESIGNATIONS_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
    }
    setValue('designation', clean, { shouldDirty: true, shouldValidate: true });
  }

  async function onSubmit(values: CreateFacultyInput) {
    setFormError(null);
    setErrorSummary([]);
    if (!idCheckState.available) {
      const msg = `${values.facultyId} is used by ${idCheckState.usedByName ?? 'another faculty member'}`;
      setFormError(msg);
      setErrorSummary([{ field: 'facultyId', message: msg, onFocus: () => setFocus('facultyId') }]);
      setFocus('facultyId');
      return;
    }

    try {
      const rawPhone = values.phone?.trim();
      const formattedPhone = rawPhone
        ? rawPhone.startsWith('+')
          ? rawPhone
          : `${countryCode} ${rawPhone}`
        : undefined;

      const payload: CreateFacultyInput = {
        ...values,
        phone: formattedPhone,
        facultyRoom: values.facultyRoom?.trim() || undefined,
        sendInvite: Boolean(values.email?.trim()) && Boolean(values.sendInvite),
      };
      await createFaculty(payload);
      try {
        localStorage.removeItem(DRAFT_KEY);
      } catch {
        // ignore
      }
      setDraftSavedAt(null);
      void queryClient.invalidateQueries({ queryKey: resourcesQueryKeys.all });
      notifySuccess(`Faculty member ${values.name} saved`);

      if (saveAndAnother) {
        reset({
          facultyId: '',
          name: '',
          email: '',
          phone: '',
          department: values.department,
          designation: values.designation,
          facultyRoom: '',
          qualifiedSubjectIds: [],
          workload: {
            minPeriods: values.workload.minPeriods,
            maxPeriods: values.workload.maxPeriods,
            maxConsecutive: values.workload.maxConsecutive,
          },
          unavailableCells: [],
          sendInvite: false,
        });
        setSaveAndAnother(false);
        setFocus('facultyId');
      } else {
        onSuccess();
      }
    } catch (err) {
      const msg = err instanceof ApiClientError ? err.message : 'Unable to save faculty';
      setFormError(msg);
      notifyError(msg, err instanceof ApiClientError ? err.requestId : undefined);
    }
  }

  function onInvalid(fieldErrors: Record<string, { message?: string }>) {
    const items: ErrorSummaryItem[] = [];
    for (const [key, val] of Object.entries(fieldErrors)) {
      if (key === 'workload') {
        items.push({
          field: 'workload',
          message: 'Check workload min/max limits',
          onFocus: () => setFocus('workload.minPeriods'),
        });
      } else {
        items.push({
          field: key,
          message: val?.message ?? `Check ${key}`,
          onFocus: () => setFocus(key as keyof CreateFacultyInput),
        });
      }
    }
    setErrorSummary(items);
    items[0]?.onFocus();
  }

  function handleCancelClick() {
    if (isDirty) setCancelConfirmOpen(true);
    else onCancel();
  }

  const departments = structureQuery.data?.departments ?? [];
  const workingDays = structureQuery.data?.workingDays ?? ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const periods = structureQuery.data?.periods ?? [
    { id: 'P1', label: 'P1', isBreak: false, durationMinutes: 50 },
    { id: 'P2', label: 'P2', isBreak: false, durationMinutes: 50 },
    { id: 'P3', label: 'P3', isBreak: false, durationMinutes: 50 },
    { id: 'P4', label: 'P4', isBreak: false, durationMinutes: 50 },
    { id: 'P5', label: 'P5', isBreak: false, durationMinutes: 50 },
    { id: 'P6', label: 'P6', isBreak: false, durationMinutes: 50 },
  ];
  const periodMinutes = structureQuery.data?.periodDurationMinutes ?? 50;
  const teachingPeriodsCount = periods.filter((p) => !p.isBreak).length;
  const weeklyCapacity = workingDays.length * teachingPeriodsCount;
  const facultyRooms = facultyRoomsQuery.data?.items ?? [];

  const departmentOptions = departments.map((d) => ({ value: d.name, label: d.name }));
  const designationOptions = Array.from(new Set([...DEFAULT_DESIGNATIONS, ...customDesignations])).map(
    (d) => ({ value: d, label: d }),
  );
  const facultyRoomOptions = [
    { value: '', label: 'None' },
    ...facultyRooms.map((rm) => ({
      value: rm._id,
      label: rm.name,
      subtitle: `${rm.building ?? ''} · ${rm.number ?? ''}`,
    })),
  ];

  // Section statuses
  const basicErrors = Boolean(
    errors.facultyId ||
      !idCheckState.available ||
      errors.name ||
      errors.email ||
      errors.department ||
      errors.designation,
  );
  const basicComplete = Boolean(
    watchedFacultyId?.trim() &&
      watchedName?.trim() &&
      watchedEmail?.trim() &&
      watchedDept?.trim() &&
      watchedDesignation?.trim() &&
      idCheckState.available,
  );
  const basicStatus: SectionStatus = basicErrors
    ? 'error'
    : basicComplete
      ? 'complete'
      : 'not_started';

  const subjectsStatus: SectionStatus = watchedQualified.length > 0 ? 'complete' : 'warning';
  const workloadOverCap = watchedMaxPeriods > weeklyCapacity;
  const workloadStatus: SectionStatus =
    errors.workload || workloadOverCap ? 'error' : watchedMaxPeriods > 0 ? 'complete' : 'not_started';
  const availabilityStatus: SectionStatus = 'complete';
  const loginStatus: SectionStatus = watchedSendInvite && watchedEmail?.trim() ? 'complete' : 'not_started';

  const sections: SectionNavItem[] = [
    { id: 'sec-basic', number: '01', title: 'Basic details', status: basicStatus },
    { id: 'sec-subjects', number: '02', title: 'Subjects', status: subjectsStatus },
    { id: 'sec-workload', number: '03', title: 'Workload', status: workloadStatus },
    { id: 'sec-availability', number: '04', title: 'Availability', status: availabilityStatus },
    { id: 'sec-access', number: '05', title: 'Login access', status: loginStatus },
  ];

  const completeness: CompletenessItem[] = [
    { id: 'c-basic', sectionId: 'sec-basic', label: 'Basic details', done: basicComplete, required: true },
    { id: 'c-subj', sectionId: 'sec-subjects', label: 'Qualified subject(s)', done: watchedQualified.length > 0 },
    { id: 'c-work', sectionId: 'sec-workload', label: 'Workload limits', done: !workloadOverCap && watchedMaxPeriods > 0, required: true },
    { id: 'c-avail', sectionId: 'sec-availability', label: 'Availability matrix', done: true },
    { id: 'c-login', sectionId: 'sec-access', label: 'Login access decided', done: true },
  ];

  const missingRequiredCount = [
    !watchedFacultyId?.trim(),
    !watchedName?.trim(),
    !watchedEmail?.trim(),
    !watchedDept?.trim(),
    !watchedDesignation?.trim(),
  ].filter(Boolean).length;

  const actionStatusText =
    missingRequiredCount > 0
      ? `${missingRequiredCount} required field(s) missing`
      : draftSavedAt
        ? `Draft saved at ${draftSavedAt}`
        : isDirty
          ? 'Unsaved changes'
          : 'Ready to save';

  const approxHoursHint = formatPeriodsToHours(watchedMaxPeriods || 0, periodMinutes);
  const emailMissing = !watchedEmail?.trim() || Boolean(errors.email);
  const minSlider = watchedMinPeriods ?? 0;
  const maxSlider = Math.min(weeklyCapacity || 60, Math.max(minSlider, watchedMaxPeriods));

  return (
    <form onSubmit={(e) => void handleSubmit(onSubmit, onInvalid)(e)}>
      <ResourceFormLayout
        kind="faculty"
        onKindChange={onKindChange}
        title="Add faculty"
        description="Create a faculty profile, assign qualified subjects, and set weekly availability."
        sections={sections}
        completeness={completeness}
        formError={formError}
        errorSummary={errorSummary}
        summary={
          <FacultySummaryCard
            facultyId={watchedFacultyId ?? ''}
            name={watchedName ?? ''}
            department={watchedDept ?? ''}
            designation={watchedDesignation ?? ''}
            qualifiedCount={watchedQualified.length}
            minPeriods={watchedMinPeriods}
            maxPeriods={watchedMaxPeriods}
            availableCount={Math.max(0, weeklyCapacity - watchedUnavailable.length)}
            totalSlots={weeklyCapacity}
            sendInvite={watchedSendInvite}
            email={watchedEmail ?? ''}
          />
        }
      >
        {hasStoredDraft ? (
          <StatusBanner
            tone="info"
            title="Saved draft found"
            message="Would you like to restore your previous unsaved faculty draft?"
          >
            <div className="mt-2 flex gap-2">
              <button
                type="button"
                onClick={restoreDraft}
                className="rounded border border-white/25 bg-white/10 px-2.5 py-1 text-xs font-medium text-zinc-100 hover:bg-white/20"
              >
                Restore draft
              </button>
              <button
                type="button"
                onClick={discardDraft}
                className="rounded px-2.5 py-1 text-xs text-zinc-400 hover:text-zinc-200"
              >
                Discard
              </button>
            </div>
          </StatusBanner>
        ) : null}

        {/* Section 1: Basic details */}
        <FormSection
          id="sec-basic"
          number="01"
          title="Basic details"
          description="Identity, institutional department, designation, and optional office."
          status={basicStatus}
        >
          <FormGrid>
            <FormCol span={5}>
              <FormField
                id="fac-id"
                label="FACULTY ID"
                required
                hint={
                  idCheckState.checking
                    ? 'Checking availability...'
                    : 'Unique institutional ID (e.g. FAC-0001).'
                }
                error={
                  errors.facultyId?.message ??
                  (!idCheckState.available
                    ? `${watchedFacultyId} is used by ${idCheckState.usedByName ?? 'another faculty member'}`
                    : undefined)
                }
              >
                <InlineActionInput
                  id="fac-id"
                  {...register('facultyId')}
                  placeholder="FAC-0001"
                  hasError={Boolean(errors.facultyId || !idCheckState.available)}
                  adornment={
                    <button
                      type="button"
                      title="Suggest next ID from institution pattern"
                      aria-label="Suggest next faculty ID"
                      onClick={() => void handleSuggestId()}
                      className="rounded p-1.5 text-zinc-400 hover:bg-white/10 hover:text-zinc-100"
                    >
                      <Sparkles className="h-3.5 w-3.5" />
                    </button>
                  }
                />
              </FormField>
            </FormCol>

            <FormCol span={7}>
              <FormField id="fac-name" label="FULL NAME" required error={errors.name?.message}>
                <input
                  id="fac-name"
                  {...register('name')}
                  placeholder="e.g. Dr. Anand Rao"
                  className={inputClassName}
                />
              </FormField>
            </FormCol>
          </FormGrid>

          <FormGrid>
            <FormCol span={6}>
              <FormField id="fac-email" label="EMAIL" required error={errors.email?.message}>
                <input
                  id="fac-email"
                  type="email"
                  {...register('email')}
                  placeholder="name@institution.edu"
                  className={inputClassName}
                />
              </FormField>
            </FormCol>

            <FormCol span={6}>
              <FormField id="fac-phone" label="PHONE" optional error={errors.phone?.message}>
                <div className="flex gap-2">
                  <div className="w-32 shrink-0">
                    <Combobox
                      value={countryCode}
                      onChange={setCountryCode}
                      options={COUNTRY_CODES}
                      aria-label="Country dialing code"
                    />
                  </div>
                  <input
                    id="fac-phone"
                    type="tel"
                    {...register('phone')}
                    placeholder="98765 43210"
                    className={inputClassName}
                  />
                </div>
              </FormField>
            </FormCol>
          </FormGrid>

          <FormGrid>
            <FormCol span={4}>
              <FormField
                id="fac-dept"
                label="DEPARTMENT"
                required
                error={errors.department?.message}
                hint="From Institution Structure."
              >
                {structureQuery.isLoading ? (
                  <Skeleton className="h-10 w-full rounded-lg" />
                ) : (
                  <div className="space-y-1">
                    <Controller
                      name="department"
                      control={control}
                      render={({ field }) => (
                        <Combobox
                          value={field.value}
                          onChange={field.onChange}
                          options={departmentOptions}
                          placeholder="Select department"
                          emptyText="No departments configured"
                          aria-label="Department"
                        />
                      )}
                    />
                    <Link
                      href="/setup/structure"
                      className="inline-block text-[11px] text-zinc-400 underline-offset-4 hover:text-zinc-200 hover:underline"
                    >
                      Manage structure
                    </Link>
                  </div>
                )}
              </FormField>
            </FormCol>

            <FormCol span={4}>
              <FormField
                id="fac-desig"
                label="DESIGNATION"
                required
                error={errors.designation?.message}
              >
                <Controller
                  name="designation"
                  control={control}
                  render={({ field }) => (
                    <Combobox
                      value={field.value}
                      onChange={field.onChange}
                      options={designationOptions}
                      placeholder="Select designation"
                      addNewLabel="Add new designation"
                      onAddNew={handleAddDesignation}
                      aria-label="Designation"
                    />
                  )}
                />
              </FormField>
            </FormCol>

            <FormCol span={4}>
              <FormField
                id="fac-room"
                label="FACULTY ROOM"
                optional
                hint="Faculty rooms are never used for teaching."
                error={errors.facultyRoom?.message}
              >
                {facultyRoomsQuery.isLoading ? (
                  <Skeleton className="h-10 w-full rounded-lg" />
                ) : (
                  <div className="space-y-1">
                    <Controller
                      name="facultyRoom"
                      control={control}
                      render={({ field }) => (
                        <Combobox
                          value={field.value ?? ''}
                          onChange={field.onChange}
                          options={facultyRoomOptions}
                          placeholder="None"
                          allowClear
                          aria-label="Faculty room"
                        />
                      )}
                    />
                    <Link
                      href="/resources/new?kind=room"
                      className="inline-block text-[11px] text-zinc-400 underline-offset-4 hover:text-zinc-200 hover:underline"
                    >
                      Add a room
                    </Link>
                  </div>
                )}
              </FormField>
            </FormCol>
          </FormGrid>
        </FormSection>

        {/* Section 2: Subjects */}
        <FormSection
          id="sec-subjects"
          number="02"
          title="Subjects this faculty can teach"
          description="Select active subjects from the institutional library or create one inline."
          status={subjectsStatus}
        >
          <Controller
            name="qualifiedSubjectIds"
            control={control}
            render={({ field }) => (
              <SubjectQualificationsPicker
                selectedIds={field.value ?? []}
                onChange={field.onChange}
                selectedSubjectsCache={[] as QualifiedSubjectSummary[]}
                department={watchedDept}
                departments={departments}
              />
            )}
          />
        </FormSection>

        {/* Section 3: Workload */}
        <FormSection
          id="sec-workload"
          number="03"
          title="Workload"
          description="Weekly period range and consecutive teaching limit."
          status={workloadStatus}
          footerHint="Leave minimum or consecutive limit blank for no explicit limit."
        >
          <FormGrid>
            <FormCol span={4}>
              <FormField
                id="fac-min"
                label="MIN PERIODS / WK"
                optional
                error={errors.workload?.minPeriods?.message}
              >
                <Controller
                  name="workload.minPeriods"
                  control={control}
                  render={({ field }) => (
                    <NumberStepper
                      id="fac-min"
                      value={field.value}
                      onChange={field.onChange}
                      min={0}
                      max={60}
                      allowEmpty
                      placeholder="No minimum"
                      aria-label="Minimum periods per week"
                    />
                  )}
                />
              </FormField>
            </FormCol>

            <FormCol span={4}>
              <FormField
                id="fac-max"
                label="MAX PERIODS / WK"
                required
                hint={approxHoursHint}
                error={
                  errors.workload?.maxPeriods?.message ??
                  (workloadOverCap
                    ? `Exceeds institution weekly capacity (${weeklyCapacity} periods)`
                    : undefined)
                }
              >
                <Controller
                  name="workload.maxPeriods"
                  control={control}
                  render={({ field }) => (
                    <NumberStepper
                      id="fac-max"
                      value={field.value}
                      onChange={(v) => field.onChange(v ?? 1)}
                      min={1}
                      max={60}
                      aria-label="Maximum periods per week"
                    />
                  )}
                />
              </FormField>
            </FormCol>

            <FormCol span={4}>
              <FormField
                id="fac-consec"
                label="MAX CONSECUTIVE"
                optional
                error={errors.workload?.maxConsecutive?.message}
              >
                <Controller
                  name="workload.maxConsecutive"
                  control={control}
                  render={({ field }) => (
                    <NumberStepper
                      id="fac-consec"
                      value={field.value}
                      onChange={field.onChange}
                      min={1}
                      max={12}
                      allowEmpty
                      placeholder="No limit"
                      aria-label="Maximum consecutive periods"
                    />
                  )}
                />
              </FormField>
            </FormCol>
          </FormGrid>

          {/* Capacity bar & synced range sliders */}
          <div className="space-y-2 rounded-lg border border-white/10 bg-zinc-900/40 p-4">
            <div className="flex items-center justify-between text-xs">
              <span className="font-mono uppercase text-zinc-400">WEEKLY CAPACITY RANGE</span>
              <span className="font-mono text-zinc-200">
                {minSlider}–{watchedMaxPeriods} / {weeklyCapacity} available slots
              </span>
            </div>
            <div className="relative h-2 w-full overflow-hidden rounded-full bg-white/10">
              <div
                className={`absolute top-0 h-full rounded-full transition-all ${
                  workloadOverCap ? 'bg-red-400' : 'bg-emerald-400'
                }`}
                style={{
                  left: `${Math.min(100, (minSlider / Math.max(1, weeklyCapacity)) * 100)}%`,
                  width: `${Math.min(
                    100,
                    ((Math.max(0, maxSlider - minSlider)) / Math.max(1, weeklyCapacity)) * 100,
                  )}%`,
                }}
              />
            </div>
            <div className="grid gap-3 pt-1 sm:grid-cols-2">
              <label className="flex items-center gap-2 text-xs text-zinc-400">
                <span className="w-16 shrink-0">Min ({minSlider})</span>
                <input
                  type="range"
                  min={0}
                  max={Math.max(1, watchedMaxPeriods)}
                  value={minSlider}
                  aria-label="Minimum workload slider"
                  onChange={(e) =>
                    setValue('workload.minPeriods', Number(e.target.value), {
                      shouldDirty: true,
                      shouldValidate: true,
                    })
                  }
                  className="w-full accent-zinc-200"
                />
              </label>
              <label className="flex items-center gap-2 text-xs text-zinc-400">
                <span className="w-16 shrink-0">Max ({watchedMaxPeriods})</span>
                <input
                  type="range"
                  min={Math.max(1, minSlider)}
                  max={Math.max(weeklyCapacity, 40)}
                  value={watchedMaxPeriods}
                  aria-label="Maximum workload slider"
                  onChange={(e) =>
                    setValue('workload.maxPeriods', Number(e.target.value), {
                      shouldDirty: true,
                      shouldValidate: true,
                    })
                  }
                  className="w-full accent-zinc-200"
                />
              </label>
            </div>
          </div>
        </FormSection>

        {/* Section 4: Availability */}
        <FormSection
          id="sec-availability"
          number="04"
          title="Availability"
          description="Click or drag across periods to mark unavailable slots. Breaks and lunch are locked."
          status={availabilityStatus}
        >
          <Controller
            name="unavailableCells"
            control={control}
            render={({ field }) => (
              <AvailabilityMatrixEditor
                workingDays={workingDays}
                periods={periods}
                value={field.value ?? []}
                onChange={field.onChange}
              />
            )}
          />
        </FormSection>

        {/* Section 5: Login access */}
        <FormSection
          id="sec-access"
          number="05"
          title="Login access"
          description="Optional invitation linked to this faculty profile (Faculty role fixed, expires in 7 days)."
          status={loginStatus}
        >
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-1 text-xs text-zinc-400">
              {emailMissing ? (
                <p>Enter a valid email address in Basic details to send an invitation.</p>
              ) : (
                <p>
                  Invitation will be sent to{' '}
                  <span className="font-medium text-zinc-200">{watchedEmail}</span>. They can view
                  their own timetable and submit availability change requests.
                </p>
              )}
            </div>

            <label className="flex cursor-pointer items-center gap-2.5 rounded-lg border border-white/15 bg-zinc-900/60 px-3.5 py-2 text-sm text-zinc-100">
              <input
                type="checkbox"
                disabled={emailMissing}
                {...register('sendInvite')}
                className="h-4 w-4 rounded border-white/25 accent-zinc-200 disabled:opacity-40"
              />
              <span>Send a login invitation</span>
            </label>
          </div>
        </FormSection>
      </ResourceFormLayout>

      <FormActionBar
        statusText={actionStatusText}
        primaryLabel="Save faculty"
        secondaryLabel="Save and add another"
        isSubmitting={isSubmitting}
        onCancel={handleCancelClick}
        onSecondarySubmit={() => setSaveAndAnother(true)}
        onPrimarySubmit={() => setSaveAndAnother(false)}
      />

      <ConfirmDialog
        open={cancelConfirmOpen}
        title="Discard unsaved changes?"
        description="You have unsaved details on this faculty form. Leave without saving?"
        confirmLabel="Discard changes"
        onConfirm={onCancel}
        onCancel={() => setCancelConfirmOpen(false)}
      />
    </form>
  );
}
