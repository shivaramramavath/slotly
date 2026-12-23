'use client';

import * as React from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import {
  CreateSubjectSchema,
  type CreateSubjectInput,
  type QualifiedSubjectSummary,
  type RoomType,
  type SubjectType,
} from '@slotly/contracts';
import { Button } from '@/components/ui/button';
import { FormField, inputClassName } from '@/components/ui/form-field';
import { ApiClientError } from '@/lib/api-client';
import { notifyError, notifySuccess } from '@/shared/ui/sonner-toast';
import { createSubject } from '../api/resources.api';

interface CreateSubjectDialogProps {
  open: boolean;
  onClose: () => void;
  defaultDepartment?: string;
  departments: Array<{ id: string; name: string }>;
  onCreated: (subject: QualifiedSubjectSummary) => void;
}

export function CreateSubjectDialog({
  open,
  onClose,
  defaultDepartment,
  departments,
  onCreated,
}: CreateSubjectDialogProps) {
  const {
    register,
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
      type: 'theory',
      periodsPerWeek: 4,
      consecutivePeriods: 1,
      sessionsPerWeek: 4,
      requiredRoomType: 'classroom',
      requiredEquipment: [],
      eligibleFacultyIds: [],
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

  const periodsPerWeek = watch('periodsPerWeek');
  const consecutivePeriods = watch('consecutivePeriods');
  const sessionsPerWeek = watch('sessionsPerWeek');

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
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
    >
      <div className="w-full max-w-lg rounded-lg border border-border bg-card p-6 shadow-xl">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <p className="font-mono text-[11px] uppercase tracking-wider text-muted-foreground">
              SUBJECT LIBRARY SHORTCUT
            </p>
            <h3 className="text-lg font-semibold text-foreground">Create new subject</h3>
          </div>
          <Button type="button" variant="ghost" size="sm" onClick={onClose}>
            Close
          </Button>
        </div>

        <form onSubmit={(e) => void handleSubmit(onSubmit)(e)} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <FormField id="cs-name" label="SUBJECT NAME *" error={errors.name?.message}>
              <input
                id="cs-name"
                {...register('name')}
                placeholder="e.g. Data Structures"
                className={inputClassName}
              />
            </FormField>
            <FormField id="cs-code" label="CODE *" error={errors.code?.message}>
              <input
                id="cs-code"
                {...register('code')}
                placeholder="e.g. CS-201"
                className={inputClassName}
              />
            </FormField>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <FormField id="cs-dept" label="DEPARTMENT *" error={errors.department?.message}>
              {departments.length > 0 ? (
                <select id="cs-dept" {...register('department')} className={inputClassName}>
                  <option value="">Select department</option>
                  {departments.map((d) => (
                    <option key={d.id} value={d.name}>
                      {d.name}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  id="cs-dept"
                  {...register('department')}
                  placeholder="Department"
                  className={inputClassName}
                />
              )}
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
            <FormField id="cs-type" label="TYPE *" error={errors.type?.message}>
              <select id="cs-type" {...register('type')} className={inputClassName}>
                <option value="theory">Theory</option>
                <option value="laboratory">Laboratory</option>
                <option value="tutorial">Tutorial</option>
                <option value="seminar">Seminar</option>
                <option value="practical">Practical</option>
                <option value="other">Other</option>
              </select>
            </FormField>
            <FormField
              id="cs-room-type"
              label="REQUIRED ROOM TYPE"
              error={errors.requiredRoomType?.message}
            >
              <select
                id="cs-room-type"
                {...register('requiredRoomType')}
                className={inputClassName}
              >
                {(['classroom', 'laboratory', 'computer_lab', 'science_lab', 'seminar_hall', 'other'] as RoomType[]).map(
                  (rt) => (
                    <option key={rt} value={rt}>
                      {rt.replace(/_/g, ' ')}
                    </option>
                  ),
                )}
              </select>
            </FormField>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <FormField
              id="cs-ppw"
              label="PERIODS / WK *"
              error={errors.periodsPerWeek?.message}
            >
              <input
                id="cs-ppw"
                type="number"
                {...register('periodsPerWeek', { valueAsNumber: true })}
                className={inputClassName}
              />
            </FormField>
            <FormField
              id="cs-consec"
              label="CONSECUTIVE"
              error={errors.consecutivePeriods?.message}
            >
              <input
                id="cs-consec"
                type="number"
                {...register('consecutivePeriods', { valueAsNumber: true })}
                className={inputClassName}
              />
            </FormField>
            <FormField
              id="cs-sess"
              label="SESSIONS / WK *"
              error={errors.sessionsPerWeek?.message}
            >
              <input
                id="cs-sess"
                type="number"
                {...register('sessionsPerWeek', { valueAsNumber: true })}
                className={inputClassName}
              />
            </FormField>
          </div>

          {Number(sessionsPerWeek) * Number(consecutivePeriods) !== Number(periodsPerWeek) && (
            <p className="text-xs text-amber-400">
              Sessions per week ({sessionsPerWeek}) × consecutive ({consecutivePeriods}) must equal{' '}
              {periodsPerWeek}.
            </p>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={onClose}>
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
