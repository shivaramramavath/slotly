import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import type { BlueprintDocumentState } from '@slotly/ops';
import type { ValidationSnapshot } from '@slotly/validation';
import {
  AvailabilityRule,
  ConsecutiveLimitRule,
  ConstraintPropagationEngine,
  DailyLimitRule,
  FacultyNoOverlapRule,
  LabSchedulingSoftRule,
  RoomNoOverlapRule,
  SectionNoOverlapRule,
  SolverRuleRegistry,
  SolverThreadPool,
  WorkloadLimitRule,
  buildRequirements,
  compatibleRooms,
  createGridState,
  decomposeComponents,
  type SolverSolveRequest,
} from './index.js';

function makeFixture(): {
  snapshot: ValidationSnapshot;
  state: BlueprintDocumentState;
  request: SolverSolveRequest;
} {
  const snapshot: ValidationSnapshot = {
    faculty: [
      {
        id: 'fac-1',
        facultyId: 'FAC-1',
        name: 'Dr. Rao',
        department: 'CSE',
        qualifiedSubjectIds: ['sub-1', 'sub-3'],
        maxPeriods: 20,
        unavailableCount: 1,
        unavailableSlots: [{ day: 'Mon', period: 1 }],
        archived: false,
      },
      {
        id: 'fac-2',
        facultyId: 'FAC-2',
        name: 'Ms. Priya',
        department: 'CSE',
        qualifiedSubjectIds: ['sub-2', 'sub-lab'],
        maxPeriods: 20,
        unavailableCount: 0,
        archived: false,
      },
    ],
    subjects: [
      {
        id: 'sub-1',
        code: 'CS101',
        name: 'Algorithms',
        requiredRoomType: 'CLASSROOM',
        requiredEquipment: [],
        archived: false,
      },
      {
        id: 'sub-2',
        code: 'CS102',
        name: 'Databases',
        requiredRoomType: 'CLASSROOM',
        requiredEquipment: [],
        archived: false,
      },
      {
        id: 'sub-lab',
        code: 'CS103L',
        name: 'Networks Lab',
        requiredRoomType: 'LAB',
        requiredEquipment: ['PC'],
        archived: false,
      },
    ],
    rooms: [
      {
        id: 'rm-101',
        name: 'Room 101',
        type: 'CLASSROOM',
        capacity: 70,
        equipment: [],
        archived: false,
      },
      {
        id: 'rm-102',
        name: 'Room 102',
        type: 'CLASSROOM',
        capacity: 70,
        equipment: [],
        archived: false,
      },
      {
        id: 'rm-lab1',
        name: 'Lab 1',
        type: 'LAB',
        capacity: 70,
        equipment: ['PC'],
        archived: false,
      },
    ],
  };

  const state: BlueprintDocumentState = {
    rev: 1,
    scope: {
      departmentIds: ['dept-cse'],
      programIds: [],
      yearOfStudy: '2',
      semester: '3',
      academicYear: '2026-27',
      term: 'Autumn',
    },
    hierarchyNodes: [],
    curriculumSource: 'new',
    sections: [
      { sectionId: 'sec-a', name: 'CSE-A', strength: 60, fixedRoomId: null, batches: [] },
      { sectionId: 'sec-b', name: 'CSE-B', strength: 55, fixedRoomId: null, batches: [] },
    ],
    subjects: [
      {
        subjectId: 'sub-1',
        code: 'CS101',
        name: 'Algorithms',
        periodsPerWeek: 3,
        consecutivePeriods: 1,
        requiredRoomType: 'CLASSROOM',
        requiredEquipment: [],
        isRequired: true,
        assignedFacultyId: 'fac-1',
        electiveGroup: null,
      },
      {
        subjectId: 'sub-lab',
        code: 'CS103L',
        name: 'Networks Lab',
        periodsPerWeek: 2,
        consecutivePeriods: 2,
        requiredRoomType: 'LAB',
        requiredEquipment: ['PC'],
        isRequired: true,
        assignedFacultyId: 'fac-2',
        electiveGroup: null,
      },
      {
        subjectId: 'sub-2',
        code: 'CS102',
        name: 'Databases',
        periodsPerWeek: 3,
        consecutivePeriods: 1,
        requiredRoomType: 'CLASSROOM',
        requiredEquipment: [],
        isRequired: true,
        assignedFacultyId: 'fac-2',
        electiveGroup: null,
      },
    ],
    missingRequiredSubjects: [],
    overrides: {},
    advanced: {},
    layoutPositions: {},
  };

  const request: SolverSolveRequest = {
    runId: 'run-test-1',
    institutionId: 'inst-1',
    snapshotHash: 'hash-123',
    workingDays: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'],
    periodsPerDay: 6,
    alternatives: 3,
    timeLimitSeconds: 10,
    seed: 42,
    snapshot,
    state,
    constraints: {
      workloadHardLimitEnabled: true,
      facultyMaxPeriodsPerDay: 5,
      facultyMaxConsecutive: 3,
      sectionMaxPeriodsPerDay: 6,
      sectionMaxConsecutive: 3,
      labRequiredConsecutive: 2,
    },
    priorities: {
      studentGaps: 'High',
      workloadBalance: 'Medium',
      labScheduling: 'High',
      roomUtilization: 'Low',
      evenDistribution: 'Medium',
    },
  };

  return { snapshot, state, request };
}

describe('@slotly/solver rules and model builder', () => {
  it('checks hard rules independently', () => {
    const { request } = makeFixture();
    const { requirements } = buildRequirements(request);
    const state = createGridState(requirements, request);
    const req0 = requirements[0]!;
    const rmIdx = state.roomIndexById.get(req0.compatibleRooms[0]!.id)!;

    // Mon period 1 is unavailable for fac-1
    expect(new AvailabilityRule().isSatisfied(state, req0, 0, 1, rmIdx)).toBe(false);
    expect(new AvailabilityRule().isSatisfied(state, req0, 0, 2, rmIdx)).toBe(true);

    // Mark Mon period 2 busy for section
    const secIdx = state.sectionIndexById.get(req0.section.sectionId)!;
    state.secBusy[secIdx]![0] = 1 << 2;
    expect(new SectionNoOverlapRule().isSatisfied(state, req0, 0, 2, rmIdx)).toBe(false);
    expect(new FacultyNoOverlapRule().isSatisfied(state, req0, 0, 2, rmIdx)).toBe(true);
    expect(new RoomNoOverlapRule().isSatisfied(state, req0, 0, 2, rmIdx)).toBe(true);

    // Daily limit check
    const facIdx = state.facultyIndexById.get(req0.faculty.id)!;
    state.facDayCount[facIdx]![0] = 5;
    expect(new DailyLimitRule().isSatisfied(state, req0, 0)).toBe(false);

    // Consecutive limit check
    state.facBusy[facIdx]![1] = (1 << 1) | (1 << 2) | (1 << 3);
    expect(new ConsecutiveLimitRule().isSatisfied(state, req0, 1, 4)).toBe(false);

    // Workload limit check
    state.facTotalLoad[facIdx] = 20;
    expect(new WorkloadLimitRule().isSatisfied(state, req0)).toBe(false);

    // Lab soft rule penalizes last period
    const labReq = requirements.find((r) => r.subject.requiredRoomType === 'LAB')!;
    expect(new LabSchedulingSoftRule().scorePlacement(state, labReq, 0, 5)).toBeGreaterThan(0);
  });

  it('honors centralized nodeResources room pools in compatibleRooms', () => {
    const { snapshot, state } = makeFixture();
    const rooms = compatibleRooms(
      snapshot.subjects[0]!,
      state.sections[0]!,
      state.subjects[0]!,
      snapshot.rooms,
      new Set(['rm-102']),
    );
    expect(rooms.map((r) => r.id)).toEqual(['rm-102']);
  });

  it('decomposes disconnected components via union-find', () => {
    const { request } = makeFixture();
    const { requirements } = buildRequirements(request);
    const components = decomposeComponents(requirements);
    // All share fac-2 or rooms so here it's 1 connected component
    expect(components.length).toBeGreaterThanOrEqual(1);
    expect(components.flat().length).toBe(requirements.length);
  });
});

describe('@slotly/solver ConstraintPropagationEngine', () => {
  it('generates deterministic, conflict-free alternatives', () => {
    const { request } = makeFixture();
    const engine = new ConstraintPropagationEngine(SolverRuleRegistry.createDefault());

    const res1 = engine.solve(request);
    const res2 = engine.solve(request);

    expect(res1.status).toBe('COMPLETED');
    expect(res1.candidates).toHaveLength(3);
    expect(res1.candidates.map((c) => c.optionKey)).toEqual(['A', 'B', 'C']);

    // Determinism check
    expect(res1.candidates[0]!.cells).toEqual(res2.candidates[0]!.cells);

    // Zero overlaps & unavailability respected across all candidates
    for (const cand of res1.candidates) {
      const secSlots = new Set<string>();
      const facSlots = new Set<string>();
      const rmSlots = new Set<string>();

      for (const cell of cand.cells) {
        const sKey = `${cell.sectionId}:${cell.day}:${cell.period}`;
        const fKey = `${cell.facultyId}:${cell.day}:${cell.period}`;
        const rKey = `${cell.roomId}:${cell.day}:${cell.period}`;
        expect(secSlots.has(sKey)).toBe(false);
        expect(facSlots.has(fKey)).toBe(false);
        expect(rmSlots.has(rKey)).toBe(false);
        secSlots.add(sKey);
        facSlots.add(fKey);
        rmSlots.add(rKey);

        if (cell.facultyId === 'fac-1') {
          expect(!(cell.day === 'Mon' && cell.period === 1)).toBe(true);
        }
      }
    }
  });

  it('diagnoses infeasibility when resources cannot satisfy demand', () => {
    const { request } = makeFixture();
    // Require 35 periods for sec-a in a 30-slot week
    request.state.subjects[0]!.periodsPerWeek = 35;

    const engine = new ConstraintPropagationEngine();
    const res = engine.solve(request);

    expect(['INFEASIBLE', 'PARTIAL']).toContain(res.status);
    expect(res.failure).toBeDefined();
    expect(res.failure!.sections.length).toBeGreaterThan(0);
  });

  it('supports cooperative cancellation', () => {
    const { request } = makeFixture();
    const engine = new ConstraintPropagationEngine();
    const res = engine.solve(request, { shouldCancel: () => true });

    expect(res.status).toBe('CANCELLED');
    expect(res.candidates).toHaveLength(0);
  });
});

describe('@slotly/solver SolverThreadPool', () => {
  it('executes solves in worker threads and reports pool stats', async () => {
    const { request } = makeFixture();
    const here = path.dirname(fileURLToPath(import.meta.url));
    const distWorker = path.resolve(here, '../dist/worker-entry.js');

    const pool = new SolverThreadPool({
      poolSize: 1,
      maxQueueSize: 4,
      maxPerInstitution: 2,
      workerMaxMemoryMb: 256,
      workerEntryPath: distWorker,
    });

    try {
      const progressEvents: number[] = [];
      const res = await pool.solve(request, (ev) => {
        progressEvents.push(ev.percent);
      });

      expect(res.status).toBe('COMPLETED');
      expect(res.candidates).toHaveLength(3);
      expect(progressEvents.length).toBeGreaterThan(0);

      const stats = pool.getStats();
      expect(stats.completedJobs).toBe(1);
      expect(stats.activeWorkers).toBe(1);
      expect(stats.eventLoopLagMs.p95).toBeGreaterThanOrEqual(0);
    } finally {
      await pool.shutdown();
    }
  });
});
