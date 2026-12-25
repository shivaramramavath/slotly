'use client';

import * as React from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Controller, useForm } from 'react-hook-form';
import { CreateRoomSchema, type CreateRoomInput, type RoomType } from '@slotly/contracts';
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
  type SectionStatus,
} from '@/shared/ui/form-section';
import { notifyError, notifySuccess, notifyWarning } from '@/shared/ui/sonner-toast';
import {
  createRoom,
  fetchInstitutionStructureSummary,
  resourcesQueryKeys,
} from '../api/resources.api';
import { AvailabilityMatrixEditor } from './availability-matrix-editor';
import { ResourceFormLayout } from './resource-form-layout';

const ROOM_TYPES: Array<{ value: RoomType; label: string; subtitle?: string }> = [
  { value: 'classroom', label: 'Classroom' },
  { value: 'laboratory', label: 'Laboratory' },
  { value: 'computer_lab', label: 'Computer Lab' },
  { value: 'science_lab', label: 'Science Lab' },
  { value: 'seminar_hall', label: 'Seminar Hall' },
  {
    value: 'faculty_room',
    label: 'Faculty Room',
    subtitle: 'Office/cabin only — never used for teaching',
  },
  { value: 'other', label: 'Other' },
];

interface RoomFormProps {
  onSuccess: () => void;
  onCancel: () => void;
  onKindChange?: (next: 'faculty' | 'subject' | 'room') => void;
  onDirtyChange?: (dirty: boolean) => void;
}

export function RoomForm({
  onSuccess,
  onCancel,
  onKindChange,
  onDirtyChange,
}: RoomFormProps) {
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
    resolver: zodResolver(CreateRoomSchema),
    defaultValues: {
      name: '',
      number: '',
      building: '',
      floor: 'G',
      capacity: 60,
      ownerDepartment: 'Shared',
      type: 'classroom' as RoomType,
      equipment: [] as string[],
      unavailableCells: [] as Array<{ day: string; slotId: string }>,
      fixedForSectionId: null as string | null,
    },
  });

  React.useEffect(() => {
    onDirtyChange?.(isDirty);
  }, [isDirty, onDirtyChange]);

  const name = watch('name') ?? '';
  const number = watch('number') ?? '';
  const building = watch('building') ?? '';
  const capacity = watch('capacity') ?? 60;
  const type = watch('type') ?? 'classroom';

  const basicComplete = Boolean(name.trim() && number.trim() && building.trim());
  const basicStatus: SectionStatus =
    errors.name || errors.number || errors.building
      ? 'error'
      : basicComplete
        ? 'complete'
        : 'not_started';

  const workingDays = structureQuery.data?.workingDays ?? ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const periods = structureQuery.data?.periods ?? [
    { id: 'P1', label: 'P1', isBreak: false, durationMinutes: 50 },
    { id: 'P2', label: 'P2', isBreak: false, durationMinutes: 50 },
    { id: 'P3', label: 'P3', isBreak: false, durationMinutes: 50 },
    { id: 'P4', label: 'P4', isBreak: false, durationMinutes: 50 },
    { id: 'P5', label: 'P5', isBreak: false, durationMinutes: 50 },
    { id: 'P6', label: 'P6', isBreak: false, durationMinutes: 50 },
  ];

  async function onSubmit(values: CreateRoomInput) {
    setFormError(null);
    try {
      const res = await createRoom({
        ...values,
        fixedForSectionId: values.fixedForSectionId?.trim() || null,
      });
      res.warnings.forEach((w) => notifyWarning(w));
      void queryClient.invalidateQueries({ queryKey: resourcesQueryKeys.all });
      notifySuccess(`Room ${values.name} created`);
      onSuccess();
    } catch (err) {
      const msg = err instanceof ApiClientError ? err.message : 'Unable to save room';
      setFormError(msg);
      notifyError(msg, err instanceof ApiClientError ? err.requestId : undefined);
    }
  }

  return (
    <form onSubmit={(e) => void handleSubmit(onSubmit)(e)}>
      <ResourceFormLayout
        kind="room"
        onKindChange={onKindChange}
        title="Add room"
        description="Configure a classroom, laboratory, seminar hall, or faculty room."
        sections={[
          { id: 'rm-basic', number: '01', title: 'Basic details', status: basicStatus },
          { id: 'rm-type', number: '02', title: 'Type & capacity', status: 'complete' },
          { id: 'rm-avail', number: '03', title: 'Availability', status: 'complete' },
        ]}
        completeness={[
          { id: 'rc-1', sectionId: 'rm-basic', label: 'Room name, number & building', done: basicComplete, required: true },
          { id: 'rc-2', sectionId: 'rm-type', label: 'Room type & capacity', done: capacity > 0, required: true },
          { id: 'rc-3', sectionId: 'rm-avail', label: 'Availability matrix', done: true },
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
              <p className="text-sm font-semibold text-zinc-100">{name.trim() || 'Unnamed room'}</p>
              <p className="font-mono text-[11px] text-zinc-400">
                {building.trim() || 'No building'} · {number.trim() || 'No number'}
              </p>
              <div className="flex justify-between pt-2">
                <span className="text-zinc-400">Type</span>
                <span className="capitalize text-zinc-200">{type.replace(/_/g, ' ')}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-zinc-400">Capacity</span>
                <span className="font-mono text-zinc-200">{capacity} seats</span>
              </div>
            </div>
          </div>
        }
      >
        <FormSection
          id="rm-basic"
          number="01"
          title="Basic details"
          description="Room name, number, building, and floor."
          status={basicStatus}
        >
          <FormGrid>
            <FormCol span={8}>
              <FormField id="rm-name" label="ROOM NAME" required error={errors.name?.message}>
                <input
                  id="rm-name"
                  {...register('name')}
                  placeholder="e.g. Lecture Hall A"
                  className={inputClassName}
                />
              </FormField>
            </FormCol>
            <FormCol span={4}>
              <FormField id="rm-num" label="ROOM NUMBER" required error={errors.number?.message}>
                <input
                  id="rm-num"
                  {...register('number')}
                  placeholder="e.g. C-101"
                  className={inputClassName}
                />
              </FormField>
            </FormCol>
          </FormGrid>

          <FormGrid>
            <FormCol span={8}>
              <FormField id="rm-bldg" label="BUILDING" required error={errors.building?.message}>
                <input
                  id="rm-bldg"
                  {...register('building')}
                  placeholder="e.g. Main Block"
                  className={inputClassName}
                />
              </FormField>
            </FormCol>
            <FormCol span={4}>
              <FormField id="rm-floor" label="FLOOR" error={errors.floor?.message}>
                <input id="rm-floor" {...register('floor')} className={inputClassName} />
              </FormField>
            </FormCol>
          </FormGrid>
        </FormSection>

        <FormSection
          id="rm-type"
          number="02"
          title="Type & capacity"
          description="Faculty rooms are never used for teaching."
          status="complete"
        >
          <FormGrid>
            <FormCol span={6}>
              <FormField id="rm-rtype" label="ROOM TYPE" required error={errors.type?.message}>
                <Controller
                  name="type"
                  control={control}
                  render={({ field }) => (
                    <Combobox
                      value={field.value}
                      onChange={(v) => field.onChange(v as RoomType)}
                      options={ROOM_TYPES}
                      aria-label="Room type"
                    />
                  )}
                />
              </FormField>
            </FormCol>
            <FormCol span={6}>
              <FormField id="rm-cap" label="CAPACITY" required error={errors.capacity?.message}>
                <Controller
                  name="capacity"
                  control={control}
                  render={({ field }) => (
                    <NumberStepper
                      id="rm-cap"
                      value={field.value}
                      onChange={(v) => field.onChange(v ?? 1)}
                      min={1}
                      max={2000}
                      aria-label="Room capacity"
                    />
                  )}
                />
              </FormField>
            </FormCol>
          </FormGrid>
        </FormSection>

        <FormSection
          id="rm-avail"
          number="03"
          title="Availability"
          description="Mark slots when this room is unavailable for scheduling."
          status="complete"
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
      </ResourceFormLayout>

      <FormActionBar
        statusText={isDirty ? 'Unsaved changes' : 'Ready to save'}
        primaryLabel="Save room"
        isSubmitting={isSubmitting}
        onCancel={() => (isDirty ? setCancelConfirmOpen(true) : onCancel())}
      />

      <ConfirmDialog
        open={cancelConfirmOpen}
        title="Discard unsaved changes?"
        description="Leave without saving this room?"
        confirmLabel="Discard changes"
        onConfirm={onCancel}
        onCancel={() => setCancelConfirmOpen(false)}
      />
    </form>
  );
}
