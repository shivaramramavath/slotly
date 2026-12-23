import type { BlueprintSection, BlueprintSubjectEntry } from '@slotly/ops';
import type { SnapshotFaculty, SnapshotRoom, SnapshotSubject } from '@slotly/validation';
import type {
  Requirement,
  SolverFailureDetail,
  SolverGridState,
  SolverSolveRequest,
} from './types.js';

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function isRoomTypeMatch(requiredType: string, roomType: string): boolean {
  if (!requiredType || requiredType === 'ANY') return true;
  if (requiredType === roomType) return true;
  if (
    (requiredType === 'CLASSROOM' || requiredType === 'LECTURE') &&
    (roomType === 'CLASSROOM' || roomType === 'LECTURE')
  ) {
    return true;
  }
  return false;
}

/**
 * Resolves compatible rooms for a requirement, honoring:
 * 1. Explicit fixedRoomId (for non-LAB/SPECIALIST subjects)
 * 2. Centralized Section/Batch nodeResources room pool if configured
 * 3. Room archive flag, capacity >= section strength, roomType, and equipment subset
 */
export function compatibleRooms(
  subject: SnapshotSubject,
  section: BlueprintSection,
  bpSub: BlueprintSubjectEntry,
  rooms: readonly SnapshotRoom[],
  sectionAllowedRoomIds?: ReadonlySet<string>,
): SnapshotRoom[] {
  const isLabOrSpecialist =
    subject.requiredRoomType === 'LAB' || subject.requiredRoomType === 'SPECIALIST';

  if (!isLabOrSpecialist && section.fixedRoomId) {
    const fixed = rooms.find((r) => r.id === section.fixedRoomId && !r.archived);
    if (fixed) return [fixed];
  }

  const reqEquip = new Set(subject.requiredEquipment ?? []);
  const out: SnapshotRoom[] = [];

  for (const room of rooms) {
    if (room.archived) continue;
    if (sectionAllowedRoomIds && sectionAllowedRoomIds.size > 0) {
      if (!sectionAllowedRoomIds.has(room.id)) continue;
    }
    if (room.capacity < section.strength) continue;
    if (!isRoomTypeMatch(subject.requiredRoomType, room.type)) continue;

    if (reqEquip.size > 0) {
      const roomEquip = new Set(room.equipment ?? []);
      let hasAll = true;
      for (const eq of reqEquip) {
        if (!roomEquip.has(eq)) {
          hasAll = false;
          break;
        }
      }
      if (!hasAll) continue;
    }
    out.push(room);
  }

  // Respect fixedRoomId fallback if bpSub specifies nothing else
  void bpSub;
  return out;
}

export function buildRequirements(req: SolverSolveRequest): {
  requirements: Requirement[];
  earlyFailure: SolverFailureDetail | null;
} {
  const facMap = new Map<string, SnapshotFaculty>();
  for (const f of req.snapshot.faculty) {
    if (!f.archived) facMap.set(f.id, f);
  }

  const subMap = new Map<string, SnapshotSubject>();
  for (const s of req.snapshot.subjects) {
    if (!s.archived) subMap.set(s.id, s);
  }

  const secMap = new Map<string, BlueprintSection>();
  for (const s of req.state.sections) {
    secMap.set(s.sectionId, s);
  }

  // Optional centralized room pool per section from overrides.nodeResources
  const nodeResources =
    ((req.state.overrides as Record<string, unknown> | undefined)?.nodeResources as
      | Record<string, { roomIds?: string[] }>
      | undefined) ?? {};
  const sectionRoomPools = new Map<string, Set<string>>();
  for (const sec of req.state.sections) {
    const res = nodeResources[sec.sectionId];
    if (res && Array.isArray(res.roomIds) && res.roomIds.length > 0) {
      sectionRoomPools.set(sec.sectionId, new Set(res.roomIds));
    }
  }

  const requirements: Requirement[] = [];

  for (const sec of req.state.sections) {
    for (const bpSub of req.state.subjects) {
      if (!bpSub.isRequired) continue;

      const sub = subMap.get(bpSub.subjectId);
      const fac = bpSub.assignedFacultyId ? facMap.get(bpSub.assignedFacultyId) : undefined;
      if (!sub || !fac) continue;

      const compRooms = compatibleRooms(
        sub,
        sec,
        bpSub,
        req.snapshot.rooms,
        sectionRoomPools.get(sec.sectionId),
      );

      if (compRooms.length === 0) {
        return {
          requirements: [],
          earlyFailure: {
            category: 'ROOM_ALLOCATION_FAILURE',
            title: 'No compatible room available',
            reason: `No compatible room matches capacity (${sec.strength}) and type (${sub.requiredRoomType}) for ${sub.name} in ${sec.name}.`,
            sections: [sec.name],
            subject: sub.name,
            faculty: fac.name,
            suggestions: [
              {
                label: `Add a compatible ${sub.requiredRoomType.toLowerCase()} room with capacity >= ${sec.strength}`,
                actionLabel: 'Open Resource Library',
                hrefSuffix: '/resources',
              },
              {
                label: 'Review Blueprint validation',
                actionLabel: 'Open Validation',
                hrefSuffix: '/validate',
              },
            ],
          },
        };
      }

      const blockLen =
        sub.requiredRoomType === 'LAB'
          ? Math.max(2, req.constraints.labRequiredConsecutive)
          : Math.max(1, bpSub.consecutivePeriods || 1);

      const blocksNeeded = Math.max(1, Math.floor(bpSub.periodsPerWeek / blockLen));

      for (let bIdx = 0; bIdx < blocksNeeded; bIdx++) {
        requirements.push({
          idx: requirements.length,
          section: sec,
          bpSub,
          subject: sub,
          faculty: fac,
          blockLen,
          blockIdx: bIdx,
          compatibleRooms: compRooms,
        });
      }
    }
  }

  // Fast pigeonhole capacity checks (section weekly slots & faculty workload)
  const weeklyCap = req.workingDays.length * req.periodsPerDay;
  const secPeriods = new Map<string, number>();
  const facPeriods = new Map<string, number>();
  for (const r of requirements) {
    secPeriods.set(r.section.sectionId, (secPeriods.get(r.section.sectionId) ?? 0) + r.blockLen);
    facPeriods.set(r.faculty.id, (facPeriods.get(r.faculty.id) ?? 0) + r.blockLen);
  }
  for (const sec of req.state.sections) {
    const needed = secPeriods.get(sec.sectionId) ?? 0;
    if (needed > weeklyCap) {
      return {
        requirements: [],
        earlyFailure: {
          category: 'SCHEDULING_INFEASIBLE',
          title: 'Section weekly demand exceeds available periods',
          reason: `${sec.name} requires ${needed} periods/week, but only ${weeklyCap} slots exist (${req.workingDays.length} days x ${req.periodsPerDay} periods).`,
          sections: [sec.name],
          suggestions: [
            {
              label: 'Reduce subject periods per week or add working periods',
              actionLabel: 'Open Blueprint',
              hrefSuffix: '/blueprint?step=2',
            },
          ],
        },
      };
    }
  }
  for (const fac of req.snapshot.faculty) {
    const needed = facPeriods.get(fac.id) ?? 0;
    const hardCap = req.constraints.workloadHardLimitEnabled
      ? Math.min(weeklyCap, fac.maxPeriods)
      : weeklyCap;
    if (needed > hardCap) {
      return {
        requirements: [],
        earlyFailure: {
          category: 'SCHEDULING_INFEASIBLE',
          title: 'Faculty workload exceeds available capacity',
          reason: `${fac.name} is assigned ${needed} periods/week, exceeding limit (${hardCap}).`,
          sections: req.state.sections.map((s) => s.name),
          faculty: fac.name,
          suggestions: [
            {
              label: `Reassign some subjects from ${fac.name}`,
              actionLabel: 'Open Blueprint',
              hrefSuffix: '/blueprint?step=3',
            },
          ],
        },
      };
    }
  }

  // Fast pigeonhole check for LAB room capacity
  const labPeriodsNeeded = requirements
    .filter((r) => r.subject.requiredRoomType === 'LAB')
    .reduce((sum, r) => sum + r.blockLen, 0);
  if (labPeriodsNeeded > 0) {
    const labRooms = req.snapshot.rooms.filter(
      (rm) => !rm.archived && rm.type === 'LAB',
    );
    const labCap = labRooms.length * weeklyCap;
    if (labPeriodsNeeded > labCap) {
      return {
        requirements: [],
        earlyFailure: {
          category: 'ROOM_ALLOCATION_FAILURE',
          title: 'Lab room capacity exceeded',
          reason: `Required lab periods (${labPeriodsNeeded}) exceed total available lab room slots (${labCap} across ${labRooms.length} lab(s)).`,
          sections: req.state.sections.map((s) => s.name),
          room: labRooms[0]?.name,
          period: 'All remaining lab periods',
          suggestions: [
            {
              label: 'Add another compatible lab',
              actionLabel: 'Open Resource Library',
              hrefSuffix: '/resources',
            },
          ],
        },
      };
    }
  }

  return { requirements, earlyFailure: null };
}

/**
 * Union-Find decomposition of requirements into independent connected components
 * sharing sections, faculty, or compatible rooms.
 */
export function decomposeComponents(requirements: readonly Requirement[]): Requirement[][] {
  const n = requirements.length;
  if (n === 0) return [];

  const parent = Array.from({ length: n }, (_, i) => i);
  const find = (x: number): number => {
    let curr = x;
    while (parent[curr] !== curr) {
      parent[curr] = parent[parent[curr]!]!;
      curr = parent[curr]!;
    }
    return curr;
  };
  const unite = (a: number, b: number) => {
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) parent[rb] = ra;
  };

  const secOwner = new Map<string, number>();
  const facOwner = new Map<string, number>();
  const roomOwner = new Map<string, number>();

  for (let i = 0; i < n; i++) {
    const r = requirements[i]!;
    const prevSec = secOwner.get(r.section.sectionId);
    if (prevSec !== undefined) unite(i, prevSec);
    else secOwner.set(r.section.sectionId, i);

    const prevFac = facOwner.get(r.faculty.id);
    if (prevFac !== undefined) unite(i, prevFac);
    else facOwner.set(r.faculty.id, i);

    for (const rm of r.compatibleRooms) {
      const prevRm = roomOwner.get(rm.id);
      if (prevRm !== undefined) unite(i, prevRm);
      else roomOwner.set(rm.id, i);
    }
  }

  const groups = new Map<number, Requirement[]>();
  for (let i = 0; i < n; i++) {
    const root = find(i);
    let arr = groups.get(root);
    if (!arr) {
      arr = [];
      groups.set(root, arr);
    }
    arr.push(requirements[i]!);
  }

  return Array.from(groups.values());
}

export function createGridState(
  compReqs: readonly Requirement[],
  req: SolverSolveRequest,
): SolverGridState {
  const daysCount = req.workingDays.length;
  const periodsPerDay = req.periodsPerDay;
  const dayIndexByName = new Map<string, number>();
  req.workingDays.forEach((d, idx) => dayIndexByName.set(d, idx));

  const sections: BlueprintSection[] = [];
  const sectionIndexById = new Map<string, number>();
  const faculties: SnapshotFaculty[] = [];
  const facultyIndexById = new Map<string, number>();
  const rooms: SnapshotRoom[] = [];
  const roomIndexById = new Map<string, number>();

  for (const r of compReqs) {
    if (!sectionIndexById.has(r.section.sectionId)) {
      sectionIndexById.set(r.section.sectionId, sections.length);
      sections.push(r.section);
    }
    if (!facultyIndexById.has(r.faculty.id)) {
      facultyIndexById.set(r.faculty.id, faculties.length);
      faculties.push(r.faculty);
    }
    for (const rm of r.compatibleRooms) {
      if (!roomIndexById.has(rm.id)) {
        roomIndexById.set(rm.id, rooms.length);
        rooms.push(rm);
      }
    }
  }

  const makeMatrix = (rows: number) =>
    Array.from({ length: rows }, () => new Array<number>(daysCount).fill(0));

  const facUnavail = makeMatrix(faculties.length);
  faculties.forEach((fac, fIdx) => {
    for (const slot of fac.unavailableSlots ?? []) {
      const dIdx = dayIndexByName.get(slot.day);
      if (dIdx !== undefined && slot.period >= 1 && slot.period <= periodsPerDay) {
        facUnavail[fIdx]![dIdx]! |= 1 << slot.period;
      }
    }
  });

  const roomUnavail = makeMatrix(rooms.length);
  rooms.forEach((rm, rIdx) => {
    for (const slot of rm.unavailableSlots ?? []) {
      const dIdx = dayIndexByName.get(slot.day);
      if (dIdx !== undefined && slot.period >= 1 && slot.period <= periodsPerDay) {
        roomUnavail[rIdx]![dIdx]! |= 1 << slot.period;
      }
    }
  });

  return {
    daysCount,
    periodsPerDay,
    sectionIndexById,
    facultyIndexById,
    roomIndexById,
    rooms,
    faculties,
    sections,
    secBusy: makeMatrix(sections.length),
    facBusy: makeMatrix(faculties.length),
    roomBusy: makeMatrix(rooms.length),
    facUnavail,
    roomUnavail,
    facDayCount: makeMatrix(faculties.length),
    secDayCount: makeMatrix(sections.length),
    facTotalLoad: new Array<number>(faculties.length).fill(0),
    placements: new Array(compReqs.length).fill(null),
    constraints: req.constraints,
    priorities: req.priorities,
  };
}
