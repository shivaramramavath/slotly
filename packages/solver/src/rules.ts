import type {
  ISolverHardRule,
  ISolverSoftRule,
  Requirement,
  SolverGridState,
} from './types.js';

const PRIORITY_WEIGHT: Record<string, number> = {
  CRITICAL: 8,
  HIGH: 4,
  MEDIUM: 2,
  LOW: 1,
  High: 4,
  Medium: 2,
  Low: 1,
};

export function priorityWeight(level: string | undefined): number {
  return PRIORITY_WEIGHT[level ?? 'MEDIUM'] ?? 2;
}

function blockMask(startPeriod: number, blockLen: number): number {
  let mask = 0;
  for (let o = 0; o < blockLen; o++) {
    mask |= 1 << (startPeriod + o);
  }
  return mask;
}

function maxRunLength(mask: number, periodsPerDay: number): number {
  let best = 0;
  let cur = 0;
  for (let p = 1; p <= periodsPerDay; p++) {
    if ((mask & (1 << p)) !== 0) {
      cur++;
      if (cur > best) best = cur;
    } else {
      cur = 0;
    }
  }
  return best;
}

export class SectionNoOverlapRule implements ISolverHardRule {
  readonly id = 'HARD_SECTION_NO_OVERLAP';
  readonly description = 'A section cannot have two classes at the same period.';

  isSatisfied(
    state: SolverGridState,
    req: Requirement,
    dayIdx: number,
    startPeriod: number,
  ): boolean {
    const secIdx = state.sectionIndexById.get(req.section.sectionId);
    if (secIdx === undefined) return false;
    const mask = blockMask(startPeriod, req.blockLen);
    return (state.secBusy[secIdx]![dayIdx]! & mask) === 0;
  }
}

export class FacultyNoOverlapRule implements ISolverHardRule {
  readonly id = 'HARD_FACULTY_NO_OVERLAP';
  readonly description = 'A faculty member cannot teach two classes at the same period.';

  isSatisfied(
    state: SolverGridState,
    req: Requirement,
    dayIdx: number,
    startPeriod: number,
  ): boolean {
    const facIdx = state.facultyIndexById.get(req.faculty.id);
    if (facIdx === undefined) return false;
    const mask = blockMask(startPeriod, req.blockLen);
    return (state.facBusy[facIdx]![dayIdx]! & mask) === 0;
  }
}

export class RoomNoOverlapRule implements ISolverHardRule {
  readonly id = 'HARD_ROOM_NO_OVERLAP';
  readonly description = 'A room cannot host two classes at the same period.';

  isSatisfied(
    state: SolverGridState,
    req: Requirement,
    dayIdx: number,
    startPeriod: number,
    roomIdx: number,
  ): boolean {
    const mask = blockMask(startPeriod, req.blockLen);
    return (state.roomBusy[roomIdx]![dayIdx]! & mask) === 0;
  }
}

export class AvailabilityRule implements ISolverHardRule {
  readonly id = 'HARD_AVAILABILITY';
  readonly description = 'Faculty and rooms must be available for all periods in the block.';

  isSatisfied(
    state: SolverGridState,
    req: Requirement,
    dayIdx: number,
    startPeriod: number,
    roomIdx: number,
  ): boolean {
    const facIdx = state.facultyIndexById.get(req.faculty.id);
    if (facIdx === undefined) return false;
    const mask = blockMask(startPeriod, req.blockLen);
    if ((state.facUnavail[facIdx]![dayIdx]! & mask) !== 0) return false;
    if ((state.roomUnavail[roomIdx]![dayIdx]! & mask) !== 0) return false;
    return true;
  }
}

export class DailyLimitRule implements ISolverHardRule {
  readonly id = 'HARD_DAILY_LIMIT';
  readonly description = 'Faculty and section daily period counts must not exceed configured limits.';

  isSatisfied(
    state: SolverGridState,
    req: Requirement,
    dayIdx: number,
  ): boolean {
    const facIdx = state.facultyIndexById.get(req.faculty.id);
    const secIdx = state.sectionIndexById.get(req.section.sectionId);
    if (facIdx === undefined || secIdx === undefined) return false;

    const nextFac = state.facDayCount[facIdx]![dayIdx]! + req.blockLen;
    if (nextFac > state.constraints.facultyMaxPeriodsPerDay) return false;

    const nextSec = state.secDayCount[secIdx]![dayIdx]! + req.blockLen;
    if (nextSec > state.constraints.sectionMaxPeriodsPerDay) return false;

    return true;
  }
}

export class ConsecutiveLimitRule implements ISolverHardRule {
  readonly id = 'HARD_CONSECUTIVE_LIMIT';
  readonly description = 'Faculty and section consecutive periods must not exceed configured limits.';

  isSatisfied(
    state: SolverGridState,
    req: Requirement,
    dayIdx: number,
    startPeriod: number,
  ): boolean {
    const facIdx = state.facultyIndexById.get(req.faculty.id);
    const secIdx = state.sectionIndexById.get(req.section.sectionId);
    if (facIdx === undefined || secIdx === undefined) return false;

    const mask = blockMask(startPeriod, req.blockLen);
    const nextFacMask = state.facBusy[facIdx]![dayIdx]! | mask;
    if (maxRunLength(nextFacMask, state.periodsPerDay) > state.constraints.facultyMaxConsecutive) {
      return false;
    }

    const nextSecMask = state.secBusy[secIdx]![dayIdx]! | mask;
    if (maxRunLength(nextSecMask, state.periodsPerDay) > state.constraints.sectionMaxConsecutive) {
      return false;
    }

    return true;
  }
}

export class WorkloadLimitRule implements ISolverHardRule {
  readonly id = 'HARD_FACULTY_WORKLOAD_LIMIT';
  readonly description = 'Faculty total weekly periods must not exceed maxPeriods when enabled.';

  isSatisfied(state: SolverGridState, req: Requirement): boolean {
    if (!state.constraints.workloadHardLimitEnabled) return true;
    const facIdx = state.facultyIndexById.get(req.faculty.id);
    if (facIdx === undefined) return false;
    return state.facTotalLoad[facIdx]! + req.blockLen <= req.faculty.maxPeriods;
  }
}

export class StudentGapsSoftRule implements ISolverSoftRule {
  readonly id = 'SOFT_STUDENT_GAPS';
  readonly description = 'Prefer earlier periods and compact schedules for sections.';

  scorePlacement(
    state: SolverGridState,
    req: Requirement,
    dayIdx: number,
    startPeriod: number,
  ): number {
    const w = priorityWeight(state.priorities.studentGaps);
    const secIdx = state.sectionIndexById.get(req.section.sectionId);
    let gapPenalty = w * startPeriod;

    if (secIdx !== undefined) {
      const existingMask = state.secBusy[secIdx]![dayIdx]!;
      if (existingMask !== 0) {
        // Penalize distance from already-scheduled periods on the same day
        let minDist = state.periodsPerDay;
        for (let p = 1; p <= state.periodsPerDay; p++) {
          if ((existingMask & (1 << p)) !== 0) {
            const d = Math.abs(p - startPeriod);
            if (d < minDist) minDist = d;
          }
        }
        if (minDist > 1) {
          gapPenalty += w * (minDist - 1) * 2;
        }
      }
    }
    return gapPenalty;
  }
}

export class EvenDistributionSoftRule implements ISolverSoftRule {
  readonly id = 'SOFT_EVEN_DISTRIBUTION';
  readonly description = 'Spread subject sessions across different days and support variant diversity.';

  scorePlacement(
    state: SolverGridState,
    _req: Requirement,
    dayIdx: number,
    _startPeriod: number,
    _roomIdx: number,
    variantIdx: number,
  ): number {
    const w = priorityWeight(state.priorities.evenDistribution);
    const shift = (dayIdx + variantIdx) % Math.max(1, state.daysCount);
    return w * shift;
  }
}

export class LabSchedulingSoftRule implements ISolverSoftRule {
  readonly id = 'SOFT_LAB_SCHEDULING';
  readonly description = 'Avoid placing multi-period labs on the very last slot of the day.';

  scorePlacement(
    state: SolverGridState,
    req: Requirement,
    _dayIdx: number,
    startPeriod: number,
  ): number {
    if (req.subject.requiredRoomType !== 'LAB') return 0;
    const w = priorityWeight(state.priorities.labScheduling);
    if (startPeriod + req.blockLen - 1 === state.periodsPerDay) {
      return w * 5;
    }
    return 0;
  }
}

export class FacultyLoadSoftRule implements ISolverSoftRule {
  readonly id = 'SOFT_FACULTY_LOAD';
  readonly description = 'Balance faculty teaching load evenly across working days.';

  scorePlacement(
    state: SolverGridState,
    req: Requirement,
    dayIdx: number,
  ): number {
    const facIdx = state.facultyIndexById.get(req.faculty.id);
    if (facIdx === undefined) return 0;
    const w = priorityWeight(state.priorities.workloadBalance);
    return w * state.facDayCount[facIdx]![dayIdx]!;
  }
}

export class RoomChangesSoftRule implements ISolverSoftRule {
  readonly id = 'SOFT_ROOM_CHANGES';
  readonly description = 'Prefer consistent rooms for a section within the same day.';

  scorePlacement(
    state: SolverGridState,
    req: Requirement,
    dayIdx: number,
    _startPeriod: number,
    roomIdx: number,
  ): number {
    const w = priorityWeight(state.priorities.roomUtilization);
    const targetRoomId = state.rooms[roomIdx]?.id;
    if (!targetRoomId) return 0;
    let diffCount = 0;
    for (const p of state.placements) {
      if (!p || p.dayIdx !== dayIdx) continue;
      if (state.rooms[p.roomIdx]?.id !== targetRoomId) {
        diffCount++;
      }
    }
    return diffCount > 0 ? w * 2 : 0;
  }
}

export class SolverRuleRegistry {
  constructor(
    public readonly hardRules: readonly ISolverHardRule[],
    public readonly softRules: readonly ISolverSoftRule[],
  ) {}

  static createDefault(): SolverRuleRegistry {
    return new SolverRuleRegistry(
      [
        new SectionNoOverlapRule(),
        new FacultyNoOverlapRule(),
        new RoomNoOverlapRule(),
        new AvailabilityRule(),
        new DailyLimitRule(),
        new ConsecutiveLimitRule(),
        new WorkloadLimitRule(),
      ],
      [
        new StudentGapsSoftRule(),
        new EvenDistributionSoftRule(),
        new LabSchedulingSoftRule(),
        new FacultyLoadSoftRule(),
        new RoomChangesSoftRule(),
      ],
    );
  }

  isHardSatisfied(
    state: SolverGridState,
    req: Requirement,
    dayIdx: number,
    startPeriod: number,
    roomIdx: number,
  ): boolean {
    for (let i = 0; i < this.hardRules.length; i++) {
      if (!this.hardRules[i]!.isSatisfied(state, req, dayIdx, startPeriod, roomIdx)) {
        return false;
      }
    }
    return true;
  }

  scoreSoft(
    state: SolverGridState,
    req: Requirement,
    dayIdx: number,
    startPeriod: number,
    roomIdx: number,
    variantIdx: number,
  ): number {
    let total = 0;
    for (let i = 0; i < this.softRules.length; i++) {
      total += this.softRules[i]!.scorePlacement(
        state,
        req,
        dayIdx,
        startPeriod,
        roomIdx,
        variantIdx,
      );
    }
    return total;
  }
}
