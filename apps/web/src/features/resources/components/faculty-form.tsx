'use client';

import * as React from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Controller, useForm } from 'react-hook-form';
import {
  CreateFacultySchema,
  formatPeriodsToHours,
  type CreateFacultyInput,
  type QualifiedSubjectSummary,
} from '@slotly/contracts';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { FormField, inputClassName } from '@/components/ui/form-field';
import { ApiClientError } from '@/lib/api-client';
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
import { SubjectQualificationsPicker } from './subject-qualifications-picker';

const COMMON_DESIGNATIONS = [
  'Professor',
  'Associate Professor',
  'Assistant Professor',
  'Senior Lecturer',
  'Lecturer',
  'Lab Instructor',
  'Visiting Faculty',
];

interface FacultyFormProps {
  onSuccess: () => void;
  onCancel: () => void;
}

export function FacultyForm({ onSuccess, onCancel }: FacultyFormProps) {
  const queryClient = useQueryClient();
  const [saveAndAnother, setSaveAndAnother] = React.useState(false);
  const [cancelConfirmOpen, setCancelConfirmOpen] = React.useState(false);
  const [idCheckState, setIdCheckState] = React.useState<{
    checking: boolean;
    available: boolean;
    usedByName?: string;
  }>({ checking: false, available: true });
  const [formError, setFormError] = React.useState<string | null>(null);
  const [customDesignation, setCustomDesignation] = React.useState(false);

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
      qualifiedSubjectIds: [],
      workload: {
        minPeriods: undefined,
        maxPeriods: 20,
        maxConsecutive: 4,
      },
      unavailableCells: [],
      sendInvite: false,
    },
  });

  const watchedFacultyId = watch('facultyId');
  const watchedDept = watch('department');
  const watchedEmail = watch('email');
  const watchedMaxPeriods = watch('workload.maxPeriods');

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

  async function handleSuggestId() {
    try {
      const res = await fetchNextFacultyId();
      setValue('facultyId', res.suggestedId, { shouldDirty: true, shouldValidate: true });
    } catch {
      notifyError('Unable to suggest next faculty ID');
    }
  }

  async function onSubmit(values: CreateFacultyInput) {
    setFormError(null);
    if (!idCheckState.available) {
      setFormError(
        `${values.facultyId} is used by ${idCheckState.usedByName ?? 'another faculty member'}`,
      );
      setFocus('facultyId');
      return;
    }

    try {
      const payload: CreateFacultyInput = {
        ...values,
        phone: values.phone?.trim() || undefined,
        facultyRoom: values.facultyRoom?.trim() || undefined,
        sendInvite: Boolean(values.email?.trim()) && Boolean(values.sendInvite),
      };
      await createFaculty(payload);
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

  function onInvalid(fieldErrors: Record<string, unknown>) {
    const firstKey = Object.keys(fieldErrors)[0];
    if (firstKey === 'workload') {
      setFocus('workload.minPeriods');
    } else if (firstKey) {
      setFocus(firstKey as keyof CreateFacultyInput);
    }
  }

  function handleCancelClick() {
    if (isDirty) {
      setCancelConfirmOpen(true);
    } else {
      onCancel();
    }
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
  const facultyRooms = facultyRoomsQuery.data?.items ?? [];

  const approxHoursHint = formatPeriodsToHours(watchedMaxPeriods || 0, periodMinutes);
  const emailMissing = !watchedEmail?.trim();

  return (
    <form
      onSubmit={(e) => void handleSubmit(onSubmit, onInvalid)(e)}
      className="space-y-6 pb-24"
    >
      {/* Section anchor links */}
      <nav
        aria-label="Faculty form sections"
        className="flex flex-wrap gap-2 text-xs text-muted-foreground"
      >
        {[
          { href: '#sec-basic', label: '1. Basic details' },
          { href: '#sec-subjects', label: '2. Qualified subjects' },
          { href: '#sec-workload', label: '3. Workload' },
          { href: '#sec-availability', label: '4. Availability' },
          { href: '#sec-access', label: '5. Login access' },
        ].map((item) => (
          <a
            key={item.href}
            href={item.href}
            className="rounded-md border border-border px-2.5 py-1 hover:border-foreground/40 hover:text-foreground"
          >
            {item.label}
          </a>
        ))}
      </nav>

      {formError && (
        <div
          role="alert"
          className="rounded-md border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm text-red-300"
        >
          {formError}
        </div>
      )}

      {/* Section 1: Basic details */}
      <Card id="sec-basic">
        <CardContent className="space-y-4 p-6">
          <div>
            <p className="font-mono text-[11px] uppercase tracking-wider text-muted-foreground">
              SECTION 1
            </p>
            <h2 className="text-base font-semibold text-foreground">Basic details</h2>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <FormField
              id="fac-id"
              label="FACULTY ID *"
              hint="Unique institutional identifier (e.g. FAC-0001)."
              error={
                errors.facultyId?.message ??
                (!idCheckState.available
                  ? `${watchedFacultyId} is used by ${idCheckState.usedByName ?? 'another faculty member'}`
                  : undefined)
              }
            >
              <div className="flex gap-2">
                <input
                  id="fac-id"
                  {...register('facultyId')}
                  placeholder="FAC-0001"
                  className={inputClassName}
                />
                <Button type="button" variant="secondary" size="sm" onClick={() => void handleSuggestId()}>
                  Suggest
                </Button>
              </div>
              {idCheckState.checking && (
                <p className="mt-1 text-[11px] text-muted-foreground">Checking availability...</p>
              )}
            </FormField>

            <FormField id="fac-name" label="FULL NAME *" error={errors.name?.message}>
              <input
                id="fac-name"
                {...register('name')}
                placeholder="e.g. Dr. Anand Rao"
                className={inputClassName}
              />
            </FormField>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <FormField id="fac-email" label="EMAIL *" error={errors.email?.message}>
              <input
                id="fac-email"
                type="email"
                {...register('email')}
                placeholder="name@institution.edu"
                className={inputClassName}
              />
            </FormField>

            <FormField id="fac-phone" label="PHONE" error={errors.phone?.message}>
              <input
                id="fac-phone"
                type="tel"
                {...register('phone')}
                placeholder="Optional contact number"
                className={inputClassName}
              />
            </FormField>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <FormField id="fac-dept" label="DEPARTMENT *" error={errors.department?.message}>
              {departments.length > 0 ? (
                <select id="fac-dept" {...register('department')} className={inputClassName}>
                  <option value="">Select department</option>
                  {departments.map((d) => (
                    <option key={d.id} value={d.name}>
                      {d.name}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  id="fac-dept"
                  {...register('department')}
                  placeholder="Enter department"
                  className={inputClassName}
                />
              )}
            </FormField>

            <FormField id="fac-desig" label="DESIGNATION *" error={errors.designation?.message}>
              {customDesignation ? (
                <div className="flex gap-2">
                  <input
                    id="fac-desig"
                    {...register('designation')}
                    placeholder="Enter designation"
                    className={inputClassName}
                  />
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() => setCustomDesignation(false)}
                  >
                    List
                  </Button>
                </div>
              ) : (
                <div className="flex gap-2">
                  <select id="fac-desig" {...register('designation')} className={inputClassName}>
                    <option value="">Select designation</option>
                    {COMMON_DESIGNATIONS.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() => setCustomDesignation(true)}
                  >
                    Custom
                  </Button>
                </div>
              )}
            </FormField>

            <FormField
              id="fac-room"
              label="FACULTY ROOM"
              hint="Optional office/cabin (faculty rooms only)."
              error={errors.facultyRoom?.message}
            >
              <select id="fac-room" {...register('facultyRoom')} className={inputClassName}>
                <option value="">None assigned</option>
                {facultyRooms.map((rm) => (
                  <option key={rm._id} value={rm._id}>
                    {rm.name} ({rm.number})
                  </option>
                ))}
              </select>
            </FormField>
          </div>
        </CardContent>
      </Card>

      {/* Section 2: Qualified subjects */}
      <Card id="sec-subjects">
        <CardContent className="space-y-4 p-6">
          <div>
            <p className="font-mono text-[11px] uppercase tracking-wider text-muted-foreground">
              SECTION 2
            </p>
            <h2 className="text-base font-semibold text-foreground">
              Subjects this faculty can teach
            </h2>
          </div>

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
        </CardContent>
      </Card>

      {/* Section 3: Workload */}
      <Card id="sec-workload">
        <CardContent className="space-y-4 p-6">
          <div>
            <p className="font-mono text-[11px] uppercase tracking-wider text-muted-foreground">
              SECTION 3
            </p>
            <h2 className="text-base font-semibold text-foreground">Workload limits</h2>
            <p className="text-xs text-muted-foreground">
              Leave minimum or consecutive limit blank for no explicit limit.
            </p>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <FormField
              id="fac-min"
              label="MIN PERIODS / WK"
              error={errors.workload?.minPeriods?.message}
            >
              <input
                id="fac-min"
                type="number"
                min={0}
                max={60}
                placeholder="No minimum"
                {...register('workload.minPeriods', {
                  setValueAs: (v) => (v === '' || v === null || Number.isNaN(Number(v)) ? undefined : Number(v)),
                })}
                className={inputClassName}
              />
            </FormField>

            <FormField
              id="fac-max"
              label="MAX PERIODS / WK *"
              hint={approxHoursHint}
              error={errors.workload?.maxPeriods?.message}
            >
              <input
                id="fac-max"
                type="number"
                min={1}
                max={60}
                {...register('workload.maxPeriods', { valueAsNumber: true })}
                className={inputClassName}
              />
            </FormField>

            <FormField
              id="fac-consec"
              label="MAX CONSECUTIVE PERIODS"
              error={errors.workload?.maxConsecutive?.message}
            >
              <input
                id="fac-consec"
                type="number"
                min={1}
                max={12}
                placeholder="No limit"
                {...register('workload.maxConsecutive', {
                  setValueAs: (v) => (v === '' || v === null || Number.isNaN(Number(v)) ? undefined : Number(v)),
                })}
                className={inputClassName}
              />
            </FormField>
          </div>
        </CardContent>
      </Card>

      {/* Section 4: Availability */}
      <Card id="sec-availability">
        <CardContent className="space-y-4 p-6">
          <div>
            <p className="font-mono text-[11px] uppercase tracking-wider text-muted-foreground">
              SECTION 4
            </p>
            <h2 className="text-base font-semibold text-foreground">Availability</h2>
          </div>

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
        </CardContent>
      </Card>

      {/* Section 5: Login access */}
      <Card id="sec-access">
        <CardContent className="flex flex-wrap items-center justify-between gap-4 p-6">
          <div>
            <p className="font-mono text-[11px] uppercase tracking-wider text-muted-foreground">
              SECTION 5
            </p>
            <h2 className="text-base font-semibold text-foreground">Login access</h2>
            <p className="text-xs text-muted-foreground">
              {emailMissing
                ? 'Enter a valid email address above to enable sending a Faculty login invitation.'
                : 'Send a login invitation linked to this profile with the Faculty role fixed.'}
            </p>
          </div>

          <label className="flex items-center gap-2.5 text-sm text-foreground">
            <input
              type="checkbox"
              disabled={emailMissing}
              {...register('sendInvite')}
              className="h-4 w-4 rounded border-border accent-amber-400 disabled:opacity-40"
            />
            <span>Send a login invitation</span>
          </label>
        </CardContent>
      </Card>

      {/* Sticky footer action bar */}
      <div className="sticky bottom-0 z-20 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-card/95 px-5 py-3 backdrop-blur">
        <Button type="button" variant="ghost" onClick={handleCancelClick}>
          Cancel
        </Button>
        <div className="flex items-center gap-2">
          <Button
            type="submit"
            variant="secondary"
            disabled={isSubmitting}
            onClick={() => setSaveAndAnother(true)}
          >
            Save and add another
          </Button>
          <Button
            type="submit"
            variant="primary"
            disabled={isSubmitting}
            onClick={() => setSaveAndAnother(false)}
          >
            {isSubmitting ? 'Saving...' : 'Save faculty'}
          </Button>
        </div>
      </div>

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
