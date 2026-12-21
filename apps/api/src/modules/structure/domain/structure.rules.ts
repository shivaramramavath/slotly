import type {
  DefaultsDiffItem,
  InstitutionType,
  StructureLevel,
  StructureLevelKey,
  TimetableDefaults,
  TimingSlot,
} from '@slotly/contracts';

const BASE_LEVELS: Record<StructureLevelKey, { label: string }> = {
  institution: { label: 'Institution' },
  department: { label: 'Department' },
  program: { label: 'Program' },
  yearOfStudy: { label: 'Year of study' },
  semester: { label: 'Semester' },
  class: { label: 'Class' },
  course: { label: 'Course' },
  section: { label: 'Section' },
  batch: { label: 'Batch' },
};

function level(
  key: StructureLevelKey,
  order: number,
  required: boolean,
  enabled: boolean,
): StructureLevel {
  return {
    key,
    label: BASE_LEVELS[key].label,
    originalLabel: BASE_LEVELS[key].label,
    required,
    enabled,
    order,
  };
}

export function getLevelPreset(type: InstitutionType): StructureLevel[] {
  switch (type) {
    case 'School':
      return [
        level('institution', 0, true, true),
        level('class', 1, false, true),
        level('section', 2, true, true),
        level('batch', 3, false, false),
      ];
    case 'Coaching Centre':
      return [
        level('institution', 0, true, true),
        level('course', 1, false, true),
        level('batch', 2, true, true),
        level('section', 3, false, false),
      ];
    case 'Sections Only':
      return [
        level('institution', 0, true, true),
        level('section', 1, true, true),
      ];
    case 'University':
    case 'College':
      return [
        level('institution', 0, true, true),
        level('department', 1, false, true),
        level('program', 2, false, true),
        level('yearOfStudy', 3, false, true),
        level('semester', 4, false, true),
        level('section', 5, true, true),
        level('batch', 6, false, false),
      ];
    case 'Custom':
    default:
      return [
        level('institution', 0, true, true),
        level('department', 1, false, true),
        level('program', 2, false, false),
        level('yearOfStudy', 3, false, false),
        level('semester', 4, false, false),
        level('class', 5, false, false),
        level('course', 6, false, false),
        level('section', 7, true, true),
        level('batch', 8, false, false),
      ];
  }
}

export function validateStructureLevels(
  type: InstitutionType,
  levels: readonly StructureLevel[],
): string | null {
  const inst = levels.find((l) => l.key === 'institution');
  if (!inst || !inst.enabled || !inst.required) {
    return 'Institution level is required and must remain enabled';
  }

  const requiredUnitKey: StructureLevelKey =
    type === 'Coaching Centre' ? 'batch' : 'section';
  const unit = levels.find((l) => l.key === requiredUnitKey);
  if (!unit || !unit.enabled || !unit.required) {
    return `${BASE_LEVELS[requiredUnitKey].label} level is required for ${type}`;
  }

  return null;
}

export function parseTimeToMinutes(hhmm: string): number {
  const [hStr, mStr] = hhmm.split(':');
  const h = Number(hStr);
  const m = Number(mStr);
  if (Number.isNaN(h) || Number.isNaN(m) || h < 0 || h > 23 || m < 0 || m > 59) {
    throw new Error(`Invalid time format: ${hhmm}`);
  }
  return h * 60 + m;
}

export function minutesToTime(totalMinutes: number): string {
  const wrapped = ((totalMinutes % 1440) + 1440) % 1440;
  const h = Math.floor(wrapped / 60);
  const m = wrapped % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function recalculateTimings(
  dayStart: string,
  slots: readonly Omit<TimingSlot, 'startTime' | 'endTime' | 'order'>[],
): TimingSlot[] {
  let cursor = parseTimeToMinutes(dayStart);
  return slots.map((slot, index) => {
    if (slot.durationMinutes <= 0) {
      throw new Error(`Slot "${slot.label}" must have positive duration`);
    }
    const startTime = minutesToTime(cursor);
    cursor += slot.durationMinutes;
    const endTime = minutesToTime(cursor);
    return {
      ...slot,
      order: index,
      startTime,
      endTime,
    };
  });
}

export function validateTimings(defaults: TimetableDefaults): string | null {
  if (defaults.workingDays.length === 0) {
    return 'At least one working day is required';
  }
  const periodSlots = defaults.timings.filter((t) => t.type === 'period');
  if (periodSlots.length === 0) {
    return 'At least one period slot is required';
  }
  let prevEnd = -1;
  for (const slot of defaults.timings) {
    if (slot.durationMinutes <= 0) {
      return `Slot "${slot.label}" must have positive duration`;
    }
    const start = parseTimeToMinutes(slot.startTime);
    const end = parseTimeToMinutes(slot.endTime);
    if (end <= start) {
      return `Slot "${slot.label}" end time must be after start time`;
    }
    if (start < prevEnd) {
      return `Slot "${slot.label}" overlaps with a previous slot`;
    }
    prevEnd = end;
  }
  return null;
}

export function createDefaultTimetableDefaults(): TimetableDefaults {
  const slots = [
    { id: 'p1', type: 'period' as const, label: 'P1', durationMinutes: 50 },
    { id: 'p2', type: 'period' as const, label: 'P2', durationMinutes: 50 },
    { id: 'b1', type: 'break' as const, label: 'Break', durationMinutes: 15 },
    { id: 'p3', type: 'period' as const, label: 'P3', durationMinutes: 50 },
    { id: 'p4', type: 'period' as const, label: 'P4', durationMinutes: 50 },
    { id: 'l1', type: 'lunch' as const, label: 'Lunch', durationMinutes: 50 },
    { id: 'p5', type: 'period' as const, label: 'P5', durationMinutes: 50 },
    { id: 'p6', type: 'period' as const, label: 'P6', durationMinutes: 50 },
  ];
  return {
    workingDays: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
    dayStart: '09:00',
    periodsPerDay: 6,
    periodDuration: 50,
    timings: recalculateTimings('09:00', slots),
  };
}

export function computeDefaultsDiff(
  before: TimetableDefaults,
  after: TimetableDefaults,
): DefaultsDiffItem[] {
  const fmtDays = (d: readonly string[]) => d.join(', ');
  return [
    {
      field: 'Periods per day',
      before: String(before.periodsPerDay),
      after: String(after.periodsPerDay),
      changed: before.periodsPerDay !== after.periodsPerDay,
    },
    {
      field: 'Working days',
      before: fmtDays(before.workingDays),
      after: fmtDays(after.workingDays),
      changed: fmtDays(before.workingDays) !== fmtDays(after.workingDays),
    },
    {
      field: 'Day start time',
      before: before.dayStart,
      after: after.dayStart,
      changed: before.dayStart !== after.dayStart,
    },
    {
      field: 'Period duration',
      before: `${before.periodDuration} min`,
      after: `${after.periodDuration} min`,
      changed: before.periodDuration !== after.periodDuration,
    },
  ];
}
