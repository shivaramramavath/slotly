'use client';

import * as React from 'react';
import Link from 'next/link';
import { zodResolver } from '@hookform/resolvers/zod';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Controller, useForm } from 'react-hook-form';
import {
  CreateSubjectSchema,
  type CreateSubjectInput,
  type RoomType,
  type SubjectType,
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
  NumberStepper,
  StatusBanner,
  type SectionStatus,
} from '@/shared/ui/form-section';
import { Skeleton } from '@/shared/ui/skeleton';
import { notifyError, notifySuccess } from '@/shared/ui/sonner-toast';
import {
  createSubject,
  fetchInstitutionStructureSummary,
  resourcesQueryKeys,
} from '../api/resources.api';
import { ResourceFormLayout } from './resource-form-layout';

const SUBJECT_TYPES: Array<{ value: SubjectType; label: string }> = [
  { value: 'theory', label: 'Theory' },
  { value: 'laboratory', label: 'Laboratory' },
  { value: 'tutorial', label: 'Tutorial' },
  { value: 'seminar', label: 'Seminar' },
  { value: 'practical', label: 'Practical' },
  { value: 'other', label: 'Other' },
];

const ROOM_TYPES: Array<{ value: RoomType; label: string }> = [
  { value: 'classroom', label: 'Classroom' },
  { value: 'laboratory', label: 'Laboratory' },
  { value: 'computer_lab', label: 'Computer Lab' },
  { value: 'science_lab', label: 'Science Lab' },
  { value: 'seminar_hall', label: 'Seminar Hall' },
  { value: 'other', label: 'Other' },
];

interface SubjectFormProps {
  onSuccess: () => void;
  onCancel: () => void;
  onKindChange?: (next: 'faculty' | 'subject' | 'room') => void;
  onDirtyChange?: (dirty: boolean) => void;
}

export function SubjectForm({
  onSuccess,
  onCancel,
  onKindChange,
  onDirtyChange,
}: SubjectFormProps) {
  const queryClient = useQueryClient();
  const [cancelConfirmOpen, setCancelConfirmOpen] = React.useState(false);
  const [formError, setFormError] = React.useState<string | null>(null);

  const structureQuery = useQuery({
    queryKey: ['institution', 'structure-summary'],
    queryFn: fetchInstitutionStructureSummary,
  });

  const {
    register,
    control,
    handleSubmit,
    watch,
    formState: { errors, isSubmitting, isDirty },
  } = useForm({
    resolver: zodResolver(CreateSubjectSchema),
    defaultValues: {
      name: '',
      code: '',
      department: '',
      programScope: 'All',
      yearOfStudy: 'All',
      semester: 'All',
      type: 'theory' as SubjectType,
      periodsPerWeek: 4,
      consecutivePeriods: 1,
      sessionsPerWeek: 4,
      requiredRoomType: 'classroom' as RoomType,
      requiredEquipment: [] as string[],
      eligibleFacultyIds: [] as string[],
    },
  });

  React.useEffect(() => {
    onDirtyChange?.(isDirty);
  }, [isDirty, onDirtyChange]);

  const name = watch('name') ?? '';
  const code = watch('code') ?? '';
  const department = watch('department') ?? '';
  const type = watch('type') ?? 'theory';
  const periodsPerWeek = watch('periodsPerWeek') ?? 4;
  const consecutivePeriods = watch('consecutivePeriods') ?? 1;
  const sessionsPerWeek = watch('sessionsPerWeek') ?? 4;
  const requiredRoomType = watch('requiredRoomType') ?? 'classroom';

  const scheduleValid = Number(sessionsPerWeek) * Number(consecutivePeriods) === Number(periodsPerWeek);
  const basicComplete = Boolean(name.trim() && code.trim() && department.trim());
  const basicStatus: SectionStatus =
    errors.name || errors.code || errors.department
      ? 'error'
      : basicComplete
        ? 'complete'
        : 'not_started';
  const schedStatus: SectionStatus = scheduleValid ? 'complete' : 'error';
  const roomStatus: SectionStatus = 'complete';

  const departments = structureQuery.data?.departments ?? [];
  const deptOptions = departments.map((d) => ({ value: d.name, label: d.name }));

  async function onSubmit(values: CreateSubjectInput) {
    setFormError(null);
    try {
      await createSubject(values);
      void queryClient.invalidateQueries({ queryKey: resourcesQueryKeys.all });
      notifySuccess(`Subject ${values.code} created`);
      onSuccess();
    } catch (err) {
      const msg = err instanceof ApiClientError ? err.message : 'Unable to save subject';
      setFormError(msg);
      notifyError(msg, err instanceof ApiClientError ? err.requestId : undefined);
    }
  }

  return (
    <form onSubmit={(e) => void handleSubmit(onSubmit)(e)}>
      <ResourceFormLayout
        kind="subject"
        onKindChange={onKindChange}
        title="Add subject"
        description="Define a curriculum subject, weekly schedule pattern, and room requirement."
        sections={[
          { id: 'sub-basic', number: '01', title: 'Basic details', status: basicStatus },
          { id: 'sub-sched', number: '02', title: 'Scheduling', status: schedStatus },
          { id: 'sub-room', number: '03', title: 'Room requirements', status: roomStatus },
        ]}
        completeness={[
          { id: 'sc-1', sectionId: 'sub-basic', label: 'Basic details', done: basicComplete, required: true },
          { id: 'sc-2', sectionId: 'sub-sched', label: 'Valid schedule formula', done: scheduleValid, required: true },
          { id: 'sc-3', sectionId: 'sub-room', label: 'Room type selected', done: true },
        ]}
        formError={formError}
        summary={
          <div className="rounded-xl border border-white/12 bg-zinc-950/70 p-4 text-xs">
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <span className="font-mono text-[11px] uppercase tracking-wider text-zinc-400">
                LIVE SUMMARY
              </span>
              <span className="rounded-full border border-white/15 bg-zinc-900 px-2 py-0.5 text-[10px] text-zinc-300">
                Not yet saved
              </span>
            </div>
            <div className="mt-3 space-y-2">
              <p className="text-sm font-semibold text-zinc-100">{name.trim() || 'Untitled subject'}</p>
              <p className="font-mono text-[11px] text-zinc-400">{code.trim() || 'No code'}</p>
              <div className="flex justify-between pt-2">
                <span className="text-zinc-400">Department</span>
                <span className="text-zinc-200">{department || 'Unselected'}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-zinc-400">Type</span>
                <span className="capitalize text-zinc-200">{type}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-zinc-400">Weekly schedule</span>
                <span className="font-mono text-zinc-200">
                  {sessionsPerWeek} × {consecutivePeriods} = {periodsPerWeek}p
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-zinc-400">Room type</span>
                <span className="capitalize text-zinc-200">{requiredRoomType.replace(/_/g, ' ')}</span>
              </div>
            </div>
          </div>
        }
      >
        <FormSection
          id="sub-basic"
          number="01"
          title="Basic details"
          description="Subject identity, department ownership, and academic scope."
          status={basicStatus}
        >
          <FormGrid>
            <FormCol span={8}>
              <FormField id="sub-name" label="SUBJECT NAME" required error={errors.name?.message}>
                <input
                  id="sub-name"
                  {...register('name')}
                  placeholder="e.g. Data Structures"
                  className={inputClassName}
                />
              </FormField>
            </FormCol>
            <FormCol span={4}>
              <FormField id="sub-code" label="CODE" required error={errors.code?.message}>
                <input
                  id="sub-code"
                  {...register('code')}
                  placeholder="e.g. CS-201"
                  className={inputClassName}
                />
              </FormField>
            </FormCol>
          </FormGrid>

          <FormGrid>
            <FormCol span={4}>
              <FormField id="sub-dept" label="DEPARTMENT" required error={errors.department?.message}>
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
                          options={deptOptions}
                          placeholder="Select department"
                          aria-label="Subject department"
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
              <FormField id="sub-type" label="TYPE" required error={errors.type?.message}>
                <Controller
                  name="type"
                  control={control}
                  render={({ field }) => (
                    <Combobox
                      value={field.value}
                      onChange={(v) => field.onChange(v as SubjectType)}
                      options={SUBJECT_TYPES}
                      aria-label="Subject type"
                    />
                  )}
                />
              </FormField>
            </FormCol>
            <FormCol span={4}>
              <FormField id="sub-sem" label="SEMESTER" optional error={errors.semester?.message}>
                <input
                  id="sub-sem"
                  {...register('semester')}
                  placeholder="All or Sem 3"
                  className={inputClassName}
                />
              </FormField>
            </FormCol>
          </FormGrid>
        </FormSection>

        <FormSection
          id="sub-sched"
          number="02"
          title="Scheduling requirements"
          description="Weekly period count must equal sessions × consecutive periods."
          status={schedStatus}
        >
          <FormGrid>
            <FormCol span={4}>
              <FormField id="sub-ppw" label="PERIODS / WK" required error={errors.periodsPerWeek?.message}>
                <Controller
                  name="periodsPerWeek"
                  control={control}
                  render={({ field }) => (
                    <NumberStepper
                      id="sub-ppw"
                      value={field.value}
                      onChange={(v) => field.onChange(v ?? 1)}
                      min={1}
                      max={30}
                      aria-label="Periods per week"
                    />
                  )}
                />
              </FormField>
            </FormCol>
            <FormCol span={4}>
              <FormField id="sub-sess" label="SESSIONS / WK" required error={errors.sessionsPerWeek?.message}>
                <Controller
                  name="sessionsPerWeek"
                  control={control}
                  render={({ field }) => (
                    <NumberStepper
                      id="sub-sess"
                      value={field.value}
                      onChange={(v) => field.onChange(v ?? 1)}
                      min={1}
                      max={30}
                      aria-label="Sessions per week"
                    />
                  )}
                />
              </FormField>
            </FormCol>
            <FormCol span={4}>
              <FormField id="sub-cons" label="CONSECUTIVE" error={errors.consecutivePeriods?.message}>
                <Controller
                  name="consecutivePeriods"
                  control={control}
                  render={({ field }) => (
                    <NumberStepper
                      id="sub-cons"
                      value={field.value}
                      onChange={(v) => field.onChange(v ?? 1)}
                      min={1}
                      max={8}
                      aria-label="Consecutive periods"
                    />
                  )}
                />
              </FormField>
            </FormCol>
          </FormGrid>

          {!scheduleValid ? (
            <StatusBanner
              tone="error"
              message={`Sessions (${sessionsPerWeek}) × consecutive (${consecutivePeriods}) = ${sessionsPerWeek * consecutivePeriods}, which must equal ${periodsPerWeek} periods per week.`}
            />
          ) : null}
        </FormSection>

        <FormSection
          id="sub-room"
          number="03"
          title="Room requirements"
          description="Required room type used during Blueprint allocation and solver placement."
          status={roomStatus}
        >
          <FormGrid>
            <FormCol span={6}>
              <FormField id="sub-rtype" label="REQUIRED ROOM TYPE" error={errors.requiredRoomType?.message}>
                <Controller
                  name="requiredRoomType"
                  control={control}
                  render={({ field }) => (
                    <Combobox
                      value={field.value}
                      onChange={(v) => field.onChange(v as RoomType)}
                      options={ROOM_TYPES}
                      aria-label="Required room type"
                    />
                  )}
                />
              </FormField>
            </FormCol>
          </FormGrid>
        </FormSection>
      </ResourceFormLayout>

      <FormActionBar
        statusText={isDirty ? 'Unsaved changes' : 'Ready to save'}
        primaryLabel="Save subject"
        isSubmitting={isSubmitting}
        onCancel={() => (isDirty ? setCancelConfirmOpen(true) : onCancel())}
      />

      <ConfirmDialog
        open={cancelConfirmOpen}
        title="Discard unsaved changes?"
        description="Leave without saving this subject?"
        confirmLabel="Discard changes"
        onConfirm={onCancel}
        onCancel={() => setCancelConfirmOpen(false)}
      />
    </form>
  );
}
