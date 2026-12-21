import type { BlueprintDocumentState } from '@slotly/ops';
import type {
  CandidateConstraintOptions,
  CandidateMetrics,
  RuleIssue,
  TimetableGridCell,
  ValidationSnapshot,
} from './types.js';

function slotKey(day: string, period: number): string {
  return `${day}::${period}`;
}

function makeIssue(
  stage: 'candidate' | 'final',
  ruleId: string,
  severity: 'error' | 'warning' | 'info',
  group: string,
  message: string,
  entityRefs: string[],
  suggestedFixes: Array<{ label: string; step?: number; action?: string }>,
): RuleIssue {
  return { ruleId, severity, stage, group, message, entityRefs, suggestedFixes };
}

export function evaluateCandidateRules(
  stage: 'candidate' | 'final',
  snapshot: ValidationSnapshot,
  state: BlueprintDocumentState,
  cells: readonly TimetableGridCell[],
  options: CandidateConstraintOptions = {},
): { issues: RuleIssue[]; metrics: CandidateMetrics } {
  const issues: RuleIssue[] = [];
  const workloadHard = options.workloadHardLimitEnabled ?? true;

  const facultyMap = new Map(snapshot.faculty.map((f) => [f.id, f]));
  const subjectMap = new Map(snapshot.subjects.map((s) => [s.id, s]));
  const roomMap = new Map(snapshot.rooms.map((r) => [r.id, r]));
  const sectionMap = new Map(state.sections.map((s) => [s.sectionId, s]));
  const bpSubById = new Map(state.subjects.map((s) => [s.subjectId, s]));

  // 1. HARD_NO_FACULTY_CONFLICT
  const facSlotMap = new Map<string, TimetableGridCell[]>();
  // 2. HARD_NO_ROOM_CONFLICT
  const roomSlotMap = new Map<string, TimetableGridCell[]>();
  // 3. HARD_NO_SECTION_CONFLICT
  const secSlotMap = new Map<string, TimetableGridCell[]>();

  for (const c of cells) {
    const fk = `${c.facultyId}::${slotKey(c.day, c.period)}`;
    const fl = facSlotMap.get(fk) ?? [];
    fl.push(c);
    facSlotMap.set(fk, fl);

    const rk = `${c.roomId}::${slotKey(c.day, c.period)}`;
    const rl = roomSlotMap.get(rk) ?? [];
    rl.push(c);
    roomSlotMap.set(rk, rl);

    const sk = `${c.sectionId}::${slotKey(c.day, c.period)}`;
    const sl = secSlotMap.get(sk) ?? [];
    sl.push(c);
    secSlotMap.set(sk, sl);
  }

  for (const [, groupCells] of facSlotMap) {
    if (groupCells.length > 1) {
      const first = groupCells[0]!;
      const facName = facultyMap.get(first.facultyId)?.name ?? first.facultyId;
      const secs = groupCells.map((c) => sectionMap.get(c.sectionId)?.name ?? c.sectionId).join(', ');
      issues.push(
        makeIssue(
          stage,
          'HARD_NO_FACULTY_CONFLICT',
          'error',
          'Faculty',
          `Faculty conflict: ${facName} teaches ${secs} at ${first.day} P${first.period}.`,
          [first.facultyId, ...groupCells.map((c) => c.sectionId)],
          [{ label: 'Move conflicting class', action: 'open_editor' }],
        ),
      );
    }
  }

  for (const [, groupCells] of roomSlotMap) {
    if (groupCells.length > 1) {
      const first = groupCells[0]!;
      const roomName = roomMap.get(first.roomId)?.name ?? first.roomId;
      const secs = groupCells.map((c) => sectionMap.get(c.sectionId)?.name ?? c.sectionId).join(', ');
      issues.push(
        makeIssue(
          stage,
          'HARD_NO_ROOM_CONFLICT',
          'error',
          'Rooms & labs',
          `Room conflict: ${roomName} is booked for ${secs} at ${first.day} P${first.period}.`,
          [first.roomId, ...groupCells.map((c) => c.sectionId)],
          [{ label: 'Assign another room', action: 'open_editor' }],
        ),
      );
    }
  }

  for (const [, groupCells] of secSlotMap) {
    if (groupCells.length > 1) {
      const first = groupCells[0]!;
      const secName = sectionMap.get(first.sectionId)?.name ?? first.sectionId;
      issues.push(
        makeIssue(
          stage,
          'HARD_NO_SECTION_CONFLICT',
          'error',
          'Academic structure',
          `Section conflict: ${secName} has ${groupCells.length} subjects at ${first.day} P${first.period}.`,
          [first.sectionId],
          [{ label: 'Resolve section clash', action: 'open_editor' }],
        ),
      );
    }
  }

  // Per-cell checks: 4. Faculty availability, 5. Room availability, 6. Fixed room,
  // 8. Room capacity, 9. Room type/equipment, 10. Faculty qualified
  const facPeriodsCount = new Map<string, number>();

  for (const c of cells) {
    facPeriodsCount.set(c.facultyId, (facPeriodsCount.get(c.facultyId) ?? 0) + 1);
    const fac = facultyMap.get(c.facultyId);
    const room = roomMap.get(c.roomId);
    const sub = subjectMap.get(c.subjectId);
    const sec = sectionMap.get(c.sectionId);
    const bpSub = bpSubById.get(c.subjectId);

    // 4. HARD_FACULTY_AVAILABILITY
    if (fac?.unavailableSlots?.some((u) => u.day === c.day && u.period === c.period)) {
      issues.push(
        makeIssue(
          stage,
          'HARD_FACULTY_AVAILABILITY',
          'error',
          'Faculty',
          `${fac.name} is unavailable at ${c.day} P${c.period}.`,
          [c.facultyId, c.sectionId],
          [{ label: 'Move to available period', action: 'open_editor' }],
        ),
      );
    }

    // 5. HARD_ROOM_AVAILABILITY
    if (room?.unavailableSlots?.some((u) => u.day === c.day && u.period === c.period)) {
      issues.push(
        makeIssue(
          stage,
          'HARD_ROOM_AVAILABILITY',
          'error',
          'Rooms & labs',
          `${room.name} is closed at ${c.day} P${c.period}.`,
          [c.roomId, c.sectionId],
          [{ label: 'Select open room', action: 'open_editor' }],
        ),
      );
    }

    // 6. HARD_FIXED_CLASSROOM (regular/theory classes use section's fixedRoomId when set)
    const isLabOrSpecialist =
      sub && (sub.requiredRoomType === 'LAB' || sub.requiredRoomType === 'SPECIALIST');
    if (sec?.fixedRoomId && !isLabOrSpecialist && c.roomId !== sec.fixedRoomId) {
      const fixedRoomName = roomMap.get(sec.fixedRoomId)?.name ?? sec.fixedRoomId;
      issues.push(
        makeIssue(
          stage,
          'HARD_FIXED_CLASSROOM',
          'error',
          'Rooms & labs',
          `${sec.name} regular class ${sub?.name ?? c.subjectId} must use fixed room ${fixedRoomName}.`,
          [c.sectionId, sec.fixedRoomId, c.roomId],
          [{ label: 'Use fixed classroom', action: 'open_editor' }],
        ),
      );
    }

    // 8. HARD_ROOM_CAPACITY
    if (sec && room && sec.strength > room.capacity) {
      const isFixedWarningOnly = sec.fixedRoomId === room.id;
      if (!isFixedWarningOnly) {
        issues.push(
          makeIssue(
            stage,
            'HARD_ROOM_CAPACITY',
            'error',
            'Rooms & labs',
            `${room.name} capacity (${room.capacity}) is smaller than ${sec.name} strength (${sec.strength}).`,
            [c.roomId, c.sectionId],
            [{ label: 'Use larger room', action: 'open_editor' }],
          ),
        );
      } else {
        issues.push(
          makeIssue(
            stage,
            'HARD_ROOM_CAPACITY',
            'warning',
            'Rooms & labs',
            `${sec.name} strength (${sec.strength}) exceeds ${room.name} capacity (${room.capacity}).`,
            [c.roomId, c.sectionId],
            [{ label: 'Review room capacity', step: 3 }],
          ),
        );
      }
    }

    // 9. HARD_ROOM_TYPE_EQUIPMENT
    if (sub && room) {
      if (sub.requiredRoomType && sub.requiredRoomType !== 'ANY' && room.type !== sub.requiredRoomType) {
        // Allow LECTURE/CLASSROOM equivalence if both are regular teaching rooms
        const bothRegular =
          (sub.requiredRoomType === 'CLASSROOM' || sub.requiredRoomType === 'LECTURE') &&
          (room.type === 'CLASSROOM' || room.type === 'LECTURE');
        if (!bothRegular) {
          issues.push(
            makeIssue(
              stage,
              'HARD_ROOM_TYPE_EQUIPMENT',
              'error',
              'Rooms & labs',
              `${sub.name} requires ${sub.requiredRoomType} room, but ${room.name} is ${room.type}.`,
              [c.subjectId, c.roomId],
              [{ label: 'Assign compatible room', action: 'open_editor' }],
            ),
          );
        }
      }
      for (const reqEq of sub.requiredEquipment) {
        if (!room.equipment.includes(reqEq)) {
          issues.push(
            makeIssue(
              stage,
              'HARD_ROOM_TYPE_EQUIPMENT',
              'error',
              'Rooms & labs',
              `${room.name} lacks required equipment "${reqEq}" for ${sub.name}.`,
              [c.roomId, c.subjectId],
              [{ label: 'Assign equipped room', action: 'open_editor' }],
            ),
          );
        }
      }
    }

    // 10. HARD_FACULTY_QUALIFIED
    if (fac && !fac.qualifiedSubjectIds.includes(c.subjectId)) {
      issues.push(
        makeIssue(
          stage,
          'HARD_FACULTY_QUALIFIED',
          'error',
          'Faculty',
          `${fac.name} is not qualified to teach ${sub?.name ?? bpSub?.name ?? c.subjectId}.`,
          [c.facultyId, c.subjectId],
          [{ label: 'Assign qualified faculty', step: 3 }],
        ),
      );
    }
  }

  // 7. HARD_CONSECUTIVE_LAB_BLOCKS
  const labRequired = options.labRequiredConsecutive ?? 2;
  const labCellsBySecSubDay = new Map<string, number[]>();
  for (const c of cells) {
    const sub = subjectMap.get(c.subjectId);
    if (sub?.requiredRoomType === 'LAB') {
      const k = `${c.sectionId}::${c.subjectId}::${c.day}`;
      const arr = labCellsBySecSubDay.get(k) ?? [];
      arr.push(c.period);
      labCellsBySecSubDay.set(k, arr);
    }
  }
  for (const [k, periods] of labCellsBySecSubDay) {
    const sorted = [...periods].sort((a, b) => a - b);
    const isContiguous =
      sorted.length >= labRequired &&
      sorted.every((p, idx) => idx === 0 || p === sorted[idx - 1]! + 1);
    if (!isContiguous && sorted.length > 0) {
      const [secId, subId, day] = k.split('::');
      const secName = sectionMap.get(secId!)?.name ?? secId!;
      const subName = subjectMap.get(subId!)?.name ?? subId!;
      issues.push(
        makeIssue(
          stage,
          'HARD_CONSECUTIVE_LAB_BLOCKS',
          'error',
          'Timetable constraints',
          `Lab ${subName} for ${secName} on ${day} is not in a ${labRequired}-period consecutive block.`,
          [secId!, subId!],
          [{ label: 'Group lab periods consecutively', action: 'open_editor' }],
        ),
      );
    }
  }

  // 11. HARD_ALL_MANDATORY_PERIODS
  const scheduledCounts = new Map<string, number>();
  for (const c of cells) {
    const k = `${c.sectionId}::${c.subjectId}`;
    scheduledCounts.set(k, (scheduledCounts.get(k) ?? 0) + 1);
  }
  for (const bpSub of state.subjects) {
    if (!bpSub.isRequired) continue;
    const maybeSectionId = (bpSub as unknown as { sectionId?: string }).sectionId;
    const targetSections =
      maybeSectionId && maybeSectionId !== 'ALL'
        ? [maybeSectionId]
        : state.sections.map((s) => s.sectionId);
    for (const secId of targetSections) {
      const actual = scheduledCounts.get(`${secId}::${bpSub.subjectId}`) ?? 0;
      if (actual < bpSub.periodsPerWeek) {
        const secName = sectionMap.get(secId)?.name ?? secId;
        issues.push(
          makeIssue(
            stage,
            'HARD_ALL_MANDATORY_PERIODS',
            'error',
            'Scheduling feasibility',
            `${bpSub.name} for ${secName} has ${actual} of ${bpSub.periodsPerWeek} mandatory periods scheduled.`,
            [secId, bpSub.subjectId],
            [{ label: 'Schedule missing periods', action: 'open_editor' }],
          ),
        );
      }
    }
  }

  // 12. HARD_FACULTY_WORKLOAD_LIMIT (configurable: off turns into warning)
  let highestFacultyLoad = 0;
  let highestFacultyMax = 20;
  for (const [facId, load] of facPeriodsCount) {
    const fac = facultyMap.get(facId);
    if (!fac) continue;
    if (load > highestFacultyLoad) {
      highestFacultyLoad = load;
      highestFacultyMax = fac.maxPeriods;
    }
    if (load > fac.maxPeriods) {
      issues.push(
        makeIssue(
          stage,
          'HARD_FACULTY_WORKLOAD_LIMIT',
          workloadHard ? 'error' : 'warning',
          'Faculty',
          `${fac.name} is scheduled for ${load} periods (limit ${fac.maxPeriods}).`,
          [fac.id],
          [{ label: 'Rebalance faculty load', action: 'open_editor' }],
        ),
      );
    } else if (load >= Math.max(1, fac.maxPeriods - 3)) {
      issues.push(
        makeIssue(
          stage,
          'SOFT_WORKLOAD_NEAR_LIMIT',
          'warning',
          'Faculty',
          `${fac.name} near workload limit (${load} of ${fac.maxPeriods} periods).`,
          [fac.id],
          [{ label: 'Review workload', step: 3 }],
        ),
      );
    }
  }

  // Real measured metrics
  // 1. Student gaps: count idle periods between first and last class per (section, day)
  let studentGaps = 0;
  const secDayPeriods = new Map<string, number[]>();
  for (const c of cells) {
    const k = `${c.sectionId}::${c.day}`;
    const arr = secDayPeriods.get(k) ?? [];
    arr.push(c.period);
    secDayPeriods.set(k, arr);
  }
  for (const periods of secDayPeriods.values()) {
    if (periods.length <= 1) continue;
    const minP = Math.min(...periods);
    const maxP = Math.max(...periods);
    const uniqueCount = new Set(periods).size;
    studentGaps += Math.max(0, maxP - minP + 1 - uniqueCount);
  }

  // 2. Workload balance score (0..100 based on stddev of utilization ratios)
  const ratios = Array.from(facPeriodsCount.entries()).map(([fid, load]) => {
    const maxP = facultyMap.get(fid)?.maxPeriods ?? 20;
    return maxP > 0 ? load / maxP : 1;
  });
  const meanRatio = ratios.length > 0 ? ratios.reduce((a, b) => a + b, 0) / ratios.length : 0;
  const variance =
    ratios.length > 0
      ? ratios.reduce((acc, r) => acc + (r - meanRatio) ** 2, 0) / ratios.length
      : 0;
  const workloadBalanceScore = Math.max(0, Math.round((1 - Math.sqrt(variance)) * 100));

  // 3. Soft preference score (out of 10, derived from measured properties)
  const periodsPerDay = snapshot.periodsPerDay ?? 6;
  const labInLastPeriod = cells.some(
    (c) => subjectMap.get(c.subjectId)?.requiredRoomType === 'LAB' && c.period === periodsPerDay,
  );
  let softPoints = 10;
  if (studentGaps > 6) softPoints -= 2;
  else if (studentGaps > 3) softPoints -= 1;
  if (workloadBalanceScore < 75) softPoints -= 1;
  if (labInLastPeriod) softPoints -= 1;
  const softPreferenceScore = Math.max(0, Math.min(10, softPoints));

  // 4. Overall score (0..100)
  const hardViolations = issues.filter((i) => i.severity === 'error').length;
  const rawOverall = Math.round(
    softPreferenceScore * 7.5 + workloadBalanceScore * 0.25 - studentGaps * 0.5 - hardViolations * 8,
  );
  const overallScore = Math.max(0, Math.min(100, rawOverall));

  return {
    issues,
    metrics: {
      overallScore,
      softPreferenceScore,
      softPreferenceTotal: 10,
      studentGaps,
      highestFacultyLoad,
      highestFacultyMax,
      workloadBalanceScore,
    },
  };
}
