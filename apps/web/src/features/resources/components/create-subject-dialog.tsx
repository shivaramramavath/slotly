'use client';

import * as React from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { Controller, useForm } from 'react-hook-form';
import {
  CreateSubjectSchema,
  type CreateSubjectInput,
  type QualifiedSubjectSummary,
  type RoomType,
  type SubjectType,
} from '@slotly/contracts';
import { Button } from '@/components/ui/button';
import { FormField, inputClassName } from '@/components/ui/form-field';
import { ApiClientError } from '@/shared/api/api-client';
import { Combobox } from '@/shared/ui/combobox';
import { NumberStepper } from '@/shared/ui/form-section';
import { notifyError, notifySuccess } from '@/shared/ui/sonner-toast';
import { createSubject } from '../api/resources.api';

interface CreateSubjectDialogProps {
  open: boolean;
  onClose: () => void;
  defaultDepartment?: string;
  departments: Array<{ id: string; name: string }>;
  onCreated: (subject: QualifiedSubjectSummary) => void;
}

const SUBJECT_TYPE_OPTIONS: Array<{ value: SubjectType; label: string }> = [
  { value: 'theory', label: 'Theory' },
  { value: 'laboratory', label: 'Laboratory' },
  { value: 'tutorial', label: 'Tutorial' },
  { value: 'seminar', label: 'Seminar' },
  { value: 'practical', label: 'Practical' },
  { value: 'other', label: 'Other' },
];

const ROOM_TYPE_OPTIONS: Array<{ value: RoomType; label: string }> = [
  { value: 'classroom', label: 'Classroom' },
  { value: 'laboratory', label: 'Laboratory' },
  { value: 'computer_lab', label: 'Computer Lab' },
  { value: 'science_lab', label: 'Science Lab' },
  { value: 'seminar_hall', label: 'Seminar Hall' },
  { value: 'other', label: 'Other' },
];

export function CreateSubjectDialog({
  open,
  onClose,
  defaultDepartment,
  departments,
  onCreated,
}: CreateSubjectDialogProps) {
  const {
    register,
    control,
    handleSubmit,
    reset,
    watch,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(CreateSubjectSchema),
    defaultValues: {
      name: '',
      code: '',
      department: defaultDepartment || '',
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
    if (open) {
      reset({
        name: '',
        code: '',
        department: defaultDepartment || '',
        programScope: 'All',
        yearOfStudy: 'All',
        semester: 'All',
        type: 'theory',
        periodsPerWeek: 4,
        consecutivePeriods: 1,
        sessionsPerWeek: 4,
        requiredRoomType: 'classroom',
        requiredEquipment: [],
        eligibleFacultyIds: [],
      });
    }
  }, [open, defaultDepartment, reset]);

  if (!open) return null;

  const periodsPerWeek = watch('periodsPerWeek') ?? 4;
  const consecutivePeriods = watch('consecutivePeriods') ?? 1;
  const sessionsPerWeek = watch('sessionsPerWeek') ?? 4;
  const departmentOptions = departments.map((d) => ({ value: d.name, label: d.name }));

  async function onSubmit(values: CreateSubjectInput) {
    try {
      const created = await createSubject(values);
      notifySuccess(`Created subject ${created.code} (${created.name})`);
      onCreated({
        id: created._id,
        code: created.code ?? values.code,
        name: created.name,
        department: created.department ?? values.department,
        programScope: values.programScope,
        yearOfStudy: values.yearOfStudy,
        semester: values.semester,
        type: (created.type as SubjectType) ?? values.type,
        periodsPerWeek: created.periodsPerWeek ?? values.periodsPerWeek,
        archived: false,
        eligibleFacultyCount: 0,
      });
      onClose();
    } catch (err) {
      notifyError(
        err instanceof ApiClientError ? err.message : 'Unable to create subject',
        err instanceof ApiClientError ? err.requestId : undefined,
      );
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Create subject"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
    >
      <div className="w-full max-w-lg rounded-xl border border-white/15 bg-zinc-950 p-6 shadow-2xl">
        <div className="mb-4 flex items-center justify-between border-b border-white/10 pb-3">
          <div>
            <p className="font-mono text-[11px] uppercase tracking-wider text-zinc-400">
              SUBJECT LIBRARY SHORTCUT
            </p>
            <h3 className="text-lg font-semibold text-zinc-100">Create new subject</h3>
          </div>
          <Button type="button" variant="ghost" size="sm" onClick={onClose}>
            Close
          </Button>
        </div>

        <form onSubmit={(e) => void handleSubmit(onSubmit)(e)} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <FormField id="cs-name" label="SUBJECT NAME" required error={errors.name?.message}>
              <input
                id="cs-name"
                {...register('name')}
                placeholder="e.g. Data Structures"
                className={inputClassName}
              />
            </FormField>
            <FormField id="cs-code" label="CODE" required error={errors.code?.message}>
              <input
                id="cs-code"
                {...register('code')}
                placeholder="e.g. CS-201"
                className={inputClassName}
              />
            </FormField>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <FormField id="cs-dept" label="DEPARTMENT" required error={errors.department?.message}>
              <Controller
                name="department"
                control={control}
                render={({ field }) =>
                  departmentOptions.length > 0 ? (
                    <Combobox
                      value={field.value}
                      onChange={field.onChange}
                      options={departmentOptions}
                      placeholder="Select department"
                      aria-label="Subject department"
                    />
                  ) : (
                    <input
                      id="cs-dept"
                      value={field.value ?? ''}
                      onChange={field.onChange}
                      placeholder="Department"
                      className={inputClassName}
                    />
                  )
                }
              />
            </FormField>
            <FormField id="cs-scope" label="PROGRAM" error={errors.programScope?.message}>
              <input
                id="cs-scope"
                {...register('programScope')}
                placeholder="All or B.Tech"
                className={inputClassName}
              />
            </FormField>
            <FormField id="cs-sem" label="SEMESTER" error={errors.semester?.message}>
              <input
                id="cs-sem"
                {...register('semester')}
                placeholder="All or Sem 3"
                className={inputClassName}
              />
            </FormField>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <FormField id="cs-type" label="TYPE" required error={errors.type?.message}>
              <Controller
                name="type"
                control={control}
                render={({ field }) => (
                  <Combobox
                    value={field.value}
                    onChange={(v) => field.onChange(v as SubjectType)}
                    options={SUBJECT_TYPE_OPTIONS}
                    placeholder="Select type"
                    aria-label="Subject type"
                  />
                )}
              />
            </FormField>
            <FormField
              id="cs-room-type"
              label="REQUIRED ROOM TYPE"
              error={errors.requiredRoomType?.message}
            >
              <Controller
                name="requiredRoomType"
                control={control}
                render={({ field }) => (
                  <Combobox
                    value={field.value}
                    onChange={(v) => field.onChange(v as RoomType)}
                    options={ROOM_TYPE_OPTIONS}
                    placeholder="Select room type"
                    aria-label="Required room type"
                  />
                )}
              />
            </FormField>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <FormField
              id="cs-ppw"
              label="PERIODS / WK"
              required
              error={errors.periodsPerWeek?.message}
            >
              <Controller
                name="periodsPerWeek"
                control={control}
                render={({ field }) => (
                  <NumberStepper
                    id="cs-ppw"
                    value={field.value}
                    onChange={(v) => field.onChange(v ?? 1)}
                    min={1}
                    max={30}
                    aria-label="Periods per week"
                  />
                )}
              />
            </FormField>
            <FormField
              id="cs-consec"
              label="CONSECUTIVE"
              error={errors.consecutivePeriods?.message}
            >
              <Controller
                name="consecutivePeriods"
                control={control}
                render={({ field }) => (
                  <NumberStepper
                    id="cs-consec"
                    value={field.value}
                    onChange={(v) => field.onChange(v ?? 1)}
                    min={1}
                    max={8}
                    aria-label="Consecutive periods"
                  />
                )}
              />
            </FormField>
            <FormField
              id="cs-sess"
              label="SESSIONS / WK"
              required
              error={errors.sessionsPerWeek?.message}
            >
              <Controller
                name="sessionsPerWeek"
                control={control}
                render={({ field }) => (
                  <NumberStepper
                    id="cs-sess"
                    value={field.value}
                    onChange={(v) => field.onChange(v ?? 1)}
                    min={1}
                    max={30}
                    aria-label="Sessions per week"
                  />
                )}
              />
            </FormField>
          </div>

          {Number(sessionsPerWeek) * Number(consecutivePeriods) !== Number(periodsPerWeek) && (
            <p className="text-xs text-amber-300">
              Sessions per week ({sessionsPerWeek}) × consecutive ({consecutivePeriods}) must equal{' '}
              {periodsPerWeek}.
            </p>
          )}

          <div className="flex justify-end gap-2 border-t border-white/10 pt-3">
            <Button type="button" variant="ghost" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={isSubmitting}>
              {isSubmitting ? 'Creating...' : 'Create & select subject'}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
