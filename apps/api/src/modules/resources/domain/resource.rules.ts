import type { RoomType, UnavailableCell } from '@slotly/contracts';
import type { InstitutionStructureEntity } from '../../structure/domain/entities.js';
import type { FacultyResource } from './entities.js';

export function periodsToApproxHours(periods: number, periodDurationMinutes = 50): number {
  return Math.round((periods * periodDurationMinutes) / 60);
}

export function deriveFacultyStatus(
  faculty: Pick<FacultyResource, 'archivedAt' | 'workload' | 'unavailableCells'>,
  assignedPeriods = 0,
  totalAvailableSlots = 36,
): 'archived' | 'unavailable' | 'near_limit' | 'active' {
  if (faculty.archivedAt) return 'archived';
  if (faculty.unavailableCells.length >= totalAvailableSlots) return 'unavailable';
  const ratio = faculty.workload.maxPeriods > 0 ? assignedPeriods / faculty.workload.maxPeriods : 0;
  if (ratio >= 0.85) return 'near_limit';
  return 'active';
}

export function validateSubjectSchedule(
  periodsPerWeek: number,
  consecutivePeriods: number,
  sessionsPerWeek: number,
): string | null {
  if (sessionsPerWeek * consecutivePeriods !== periodsPerWeek) {
    return `Sessions (${sessionsPerWeek}) × consecutive (${consecutivePeriods}) must equal periods per week (${periodsPerWeek}).`;
  }
  return null;
}

export function isTeachingRoomType(type: RoomType): boolean {
  return type !== 'faculty_room';
}

export function validateRoomDomainRules(input: {
  type: RoomType;
  capacity: number;
  fixedForSectionId?: string | null;
  sectionStrength?: number;
  roomName: string;
  sectionName?: string;
}): { error: string | null; warnings: string[] } {
  if (!isTeachingRoomType(input.type) && input.fixedForSectionId) {
    return {
      error: 'Faculty rooms are never used for teaching and cannot be assigned as a fixed classroom.',
      warnings: [],
    };
  }

  const warnings: string[] = [];
  if (
    input.fixedForSectionId &&
    input.sectionStrength !== undefined &&
    input.capacity < input.sectionStrength
  ) {
    const secLabel = input.sectionName ?? input.fixedForSectionId;
    warnings.push(
      `${secLabel} strength (${input.sectionStrength}) exceeds ${input.roomName} capacity (${input.capacity}).`,
    );
  }

  return { error: null, warnings };
}

export function validateRestoreReadiness(input: {
  department: string;
  unavailableCells: UnavailableCell[];
  structure: InstitutionStructureEntity;
}): { ok: boolean; checks: Array<{ label: string; status: 'ok' | 'warning' }> } {
  const deptExists = input.structure.nodes.some(
    (n) =>
      n.levelKey === 'department' &&
      (n.name.toLowerCase() === input.department.toLowerCase() ||
        (n.code && n.code.toLowerCase() === input.department.toLowerCase())),
  );

  const hasSaturday = input.structure.timetableDefaults.workingDays.includes('Sat');
  const hasSatUnavailable = input.unavailableCells.some((c) => c.day === 'Sat');

  const checks: Array<{ label: string; status: 'ok' | 'warning' }> = [
    {
      label: deptExists
        ? `Department ${input.department} exists in Institution structure`
        : `Department ${input.department} not found in Institution structure`,
      status: deptExists ? 'ok' : 'warning',
    },
    {
      label:
        hasSaturday && !hasSatUnavailable && input.unavailableCells.length > 0
          ? 'Availability uses the old 5-day week (Saturday unconfigured)'
          : 'Availability matches current working days',
      status: hasSaturday && !hasSatUnavailable && input.unavailableCells.length > 0 ? 'warning' : 'ok',
    },
  ];

  return { ok: true, checks };
}
