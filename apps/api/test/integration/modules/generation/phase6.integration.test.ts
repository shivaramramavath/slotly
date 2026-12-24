import 'reflect-metadata';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { INestApplication } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { MongoClient } from 'mongodb';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createTestAppModule } from '../../../test/support/create-test-app.js';
import { CORE_TOKENS } from '../../../../src/shared/application/interfaces/tokens.js';
import { InMemoryObjectStorageAdapter } from '../../../test/support/object-storage-inmemory.adapter.js';
import { FakeSolverAdapter } from '../../../test/support/solver-fake.adapter.js';
import { MONGO_CLIENT } from '../../../../src/infrastructure/database/database.module.js';
import { BlueprintService } from '../../../../src/modules/blueprint/application/services/blueprint.service.js';
import { ConstraintsService } from '../../../../src/modules/constraints/application/services/constraints.service.js';
import { ProjectsService } from '../../../../src/modules/projects/application/services/projects.service.js';
import { ResourceService } from '../../../../src/modules/resources/application/services/resource.service.js';
import { GenerationService } from '../../../../src/modules/generation/application/services/generation.service.js';

const MONGO_URI =
  process.env.MONGO_URI ?? 'mongodb://127.0.0.1:27017/slotly_test_p6?replicaSet=rs0';
const REDIS_URL = process.env.REDIS_URL ?? 'redis://127.0.0.1:6379';

describe('Phase 6 Integration: Constraints, Validation, Solver Pipeline & Generation', () => {
  let app: INestApplication;
  let mongo: MongoClient;
  let fakeSolver: FakeSolverAdapter;
  let projects: ProjectsService;
  let resources: ResourceService;
  let blueprint: BlueprintService;
  let constraints: ConstraintsService;
  let generation: GenerationService;

  const instId = 'inst_p6_test';
  const actorId = 'user_p6_designer';
  const principal = {
    userId: actorId,
    email: 'priya@aditya.edu',
    sessionId: 'sess_p6',
    institutionId: instId,
    role: 'DESIGNER' as const,
    platformRole: null,
    permVersion: 1,
  };

  beforeAll(async () => {
    process.env.MONGO_URI = MONGO_URI;
    process.env.REDIS_URL = REDIS_URL;

    app = await NestFactory.create(
      createTestAppModule({
        solver: new FakeSolverAdapter(),
        objectStorage: new InMemoryObjectStorageAdapter(),
      }),
      { logger: ['error', 'warn'] },
    );
    await app.init();

    mongo = app.get(MONGO_CLIENT);
    await mongo.db().dropDatabase();
    fakeSolver = app.get(CORE_TOKENS.SOLVER);

    projects = app.get(ProjectsService);
    resources = app.get(ResourceService);
    blueprint = app.get(BlueprintService);
    constraints = app.get(ConstraintsService);
    generation = app.get(GenerationService);
  });

  afterAll(async () => {
    await app?.close();
  });

  it('enforces constraint override guard, reset preview, and version bump', async () => {
    const proj = await projects.createProject(instId, actorId, {
      name: 'P6 Constraints Test',
      term: 'Autumn 2026',
      academicYear: '2026-2027',
      startFrom: 'blank',
    });

    const c1 = await constraints.getProjectConstraints(instId, proj._id);
    expect(c1.versionLabel).toBe('c1');

    // Exceeding institution rule of 4 must fail with exact message
    await expect(
      constraints.updateProjectConstraints(instId, actorId, proj._id, {
        limits: [{ key: 'FACULTY_MAX_CONSECUTIVE', current: 5 }],
      }),
    ).rejects.toThrow(/Not allowed\. A project cannot go above the institution rule of 4\./);

    // Tightening to 3 succeeds and bumps to c2
    const c2 = await constraints.updateProjectConstraints(instId, actorId, proj._id, {
      limits: [{ key: 'FACULTY_MAX_PERIODS_PER_DAY', current: 5 }],
    });
    expect(c2.versionLabel).toBe('c2');

    const preview = await constraints.previewReset(instId, proj._id);
    expect(preview.overrides.length).toBe(1);
    expect(preview.overrides[0]?.from).toBe('5');
    expect(preview.overrides[0]?.to).toBe('6');

    const c3 = await constraints.resetToDefaults(instId, actorId, proj._id);
    expect(c3.versionLabel).toBe('c3');
  });

  it('runs CSE A/B valid + tampered C invalid, rejects tampered C in Stage 5, and opens A as draft', async () => {
    const sub1 = await resources.createSubject(principal, instId, {
      code: 'CS601',
      name: 'DBMS',
      credits: 4,
      periodsPerWeek: 2,
      sessionsPerWeek: 2,
      consecutivePeriods: 1,
      requiredRoomType: 'CLASSROOM',
      requiredEquipment: [],
      eligibleFacultyIds: [],
    });
    const sub2 = await resources.createSubject(principal, instId, {
      code: 'CS602',
      name: 'OS',
      credits: 4,
      periodsPerWeek: 2,
      sessionsPerWeek: 2,
      consecutivePeriods: 1,
      requiredRoomType: 'CLASSROOM',
      requiredEquipment: [],
      eligibleFacultyIds: [],
    });
    const fac = await resources.createFaculty(principal, instId, {
      facultyId: 'FAC-P6-1',
      name: 'Dr. Anand Rao',
      department: 'CSE',
      qualifiedSubjectIds: [sub1._id, sub2._id],
      workload: { minPeriods: 4, maxPeriods: 20 },
      unavailableCells: [],
    });
    const room1 = await resources.createRoom(principal, instId, {
      name: 'Room 101',
      number: '101',
      building: 'Block A',
      type: 'CLASSROOM',
      capacity: 60,
      equipment: [],
      unavailableCells: [],
    });
    const room2 = await resources.createRoom(principal, instId, {
      name: 'Room 102',
      number: '102',
      building: 'Block A',
      type: 'CLASSROOM',
      capacity: 65,
      equipment: [],
      unavailableCells: [],
    });

    const proj = await projects.createProject(instId, actorId, {
      name: 'Autumn 2026 · B.Tech CSE',
      term: 'Autumn 2026',
      academicYear: '2026-2027',
      startFrom: 'blank',
    });

    // Blocked before blueprint has sections/subjects
    await expect(
      generation.startGeneration(instId, actorId, 'priya@aditya.edu', proj._id, {
        alternatives: 3,
        priorities: {
          workloadBalance: 'High',
          studentGaps: 'Medium',
          evenDistribution: 'Medium',
          roomUtilization: 'Medium',
          labScheduling: 'High',
        },
        timeLimitMinutes: 2,
        notifyInApp: true,
        notifyEmail: false,
      }),
    ).rejects.toThrow(/blocked/i);

    await blueprint.submitOps(principal, instId, proj.blueprintId, 0, [
      { opId: 'op1', schemaVersion: 1, actorId, type: 'addSection', sectionId: 'sec_a', name: 'CSE-A', strength: 62 },
      { opId: 'op2', schemaVersion: 1, actorId, type: 'addSection', sectionId: 'sec_b', name: 'CSE-B', strength: 58 },
      { opId: 'op3', schemaVersion: 1, actorId, type: 'setFixedRoom', sectionId: 'sec_a', roomId: room1.room._id },
      { opId: 'op4', schemaVersion: 1, actorId, type: 'setFixedRoom', sectionId: 'sec_b', roomId: room2.room._id },
      {
        opId: 'op5',
        schemaVersion: 1,
        actorId,
        type: 'addSubject',
        subjectId: sub1._id,
        code: 'CS601',
        name: 'DBMS',
        periodsPerWeek: 2,
        consecutivePeriods: 1,
        requiredRoomType: 'CLASSROOM',
        requiredEquipment: [],
        isRequired: true,
      },
      { opId: 'op5f', schemaVersion: 1, actorId, type: 'assignFaculty', subjectId: sub1._id, facultyId: fac._id },
      {
        opId: 'op6',
        schemaVersion: 1,
        actorId,
        type: 'addSubject',
        subjectId: sub2._id,
        code: 'CS602',
        name: 'OS',
        periodsPerWeek: 2,
        consecutivePeriods: 1,
        requiredRoomType: 'CLASSROOM',
        requiredEquipment: [],
        isRequired: true,
      },
      { opId: 'op6f', schemaVersion: 1, actorId, type: 'assignFaculty', subjectId: sub2._id, facultyId: fac._id },
    ]);

    fakeSolver.forceTamperedOptionC = true;
    const queued = await generation.startGeneration(instId, actorId, 'priya@aditya.edu', proj._id, {
      alternatives: 3,
      priorities: {
        workloadBalance: 'High',
        studentGaps: 'Medium',
        evenDistribution: 'Medium',
        roomUtilization: 'Medium',
        labScheduling: 'High',
      },
      timeLimitMinutes: 2,
      notifyInApp: true,
      notifyEmail: false,
      seed: 101,
    });

    const done = await generation.executeRunSynchronously(instId, queued._id);
    expect(done.status).toBe('Completed');
    expect(done.alternatives.length).toBe(3);

    const optA = done.alternatives.find((a) => a.optionKey === 'A')!;
    const optB = done.alternatives.find((a) => a.optionKey === 'B')!;
    const optC = done.alternatives.find((a) => a.optionKey === 'C')!;

    const { snapshot: cseSnap } = await projects.getProject(instId, proj._id);
    expect(cseSnap!.resources.rooms.length).toBe(2);
    expect(optA.cells.length).toBeGreaterThan(0);
    expect(optA.issues.filter((i) => i.severity === 'error')).toEqual([]);
    expect(optA.valid).toBe(true);
    expect(optB.valid).toBe(true);
    expect(optC.valid).toBe(false);
    expect(optC.hardViolations).toBeGreaterThanOrEqual(1);
    expect(optC.rank).toBeNull();
    expect(optC.recommended).toBe(false);
    expect(done.alternatives.some((a) => a.recommended && a.valid)).toBe(true);

    // Invalid Option C cannot be opened in editor
    await expect(
      generation.openOptionInEditor(instId, actorId, proj._id, done._id, optC.id),
    ).rejects.toThrow(/hard rule/);

    // Valid Option A creates a Draft version
    const draft = await generation.openOptionInEditor(instId, actorId, proj._id, done._id, optA.id);
    expect(draft.status).toBe('Draft');
    expect(draft.sourceOptionKey).toBe('A');

    // Deterministic replay with same seed produces identical cells
    fakeSolver.forceTamperedOptionC = false;
    const q2 = await generation.startGeneration(instId, actorId, 'priya@aditya.edu', proj._id, {
      alternatives: 2,
      priorities: {
        workloadBalance: 'High',
        studentGaps: 'Medium',
        evenDistribution: 'Medium',
        roomUtilization: 'Medium',
        labScheduling: 'High',
      },
      timeLimitMinutes: 2,
      notifyInApp: false,
      notifyEmail: false,
      seed: 101,
    });
    const d2 = await generation.executeRunSynchronously(instId, q2._id);
    expect(d2.alternatives[0]?.cells).toEqual(optA.cells);
  });

  it('handles Stage 4 ECE infeasibility and mid-run cancel cleanly', async () => {
    const golden = JSON.parse(
      readFileSync(
        resolve(import.meta.dirname, '../../../../../packages/validation/fixtures/candidate-golden.json'),
        'utf8',
      ),
    );
    const eceSnap = golden.eceInfeasibleLab.snapshot;
    const subLab = await resources.createSubject(principal, instId, {
      code: 'EC504L',
      name: 'Signals Lab',
      credits: 2,
      periodsPerWeek: 2,
      sessionsPerWeek: 1,
      consecutivePeriods: 2,
      requiredRoomType: 'LAB',
      requiredEquipment: ['computers'],
      eligibleFacultyIds: [],
    });
    const facSuresh = await resources.createFaculty(principal, instId, {
      facultyId: 'FAC-ECE-1',
      name: 'Mr. Suresh Kumar',
      department: 'ECE',
      qualifiedSubjectIds: [subLab._id],
      workload: { minPeriods: 2, maxPeriods: 20 },
      unavailableCells: [],
    });
    await resources.createRoom(principal, instId, {
      name: 'Computer Lab 1',
      number: 'CLAB-1',
      building: 'Block B',
      type: 'LAB',
      capacity: 60,
      equipment: ['computers'],
      unavailableCells: [],
    });

    const eceProj = await projects.createProject(instId, actorId, {
      name: 'Autumn 2026 · B.Tech ECE',
      term: 'Autumn 2026',
      academicYear: '2026-2027',
      startFrom: 'blank',
    });
    await blueprint.submitOps(principal, instId, eceProj.blueprintId, 0, [
      { opId: 'e1', schemaVersion: 1, actorId, type: 'addSection', sectionId: 'ece_a', name: 'ECE-A', strength: 50 },
      {
        opId: 'e2',
        schemaVersion: 1,
        actorId,
        type: 'addSubject',
        subjectId: subLab._id,
        code: 'EC504L',
        name: 'Signals Lab',
        periodsPerWeek: 2,
        consecutivePeriods: 2,
        requiredRoomType: 'LAB',
        requiredEquipment: ['computers'],
        isRequired: true,
      },
      { opId: 'e2f', schemaVersion: 1, actorId, type: 'assignFaculty', subjectId: subLab._id, facultyId: facSuresh._id },
    ]);

    const { snapshot } = await projects.getProject(instId, eceProj._id);
    fakeSolver.scriptedResponses.set(snapshot!.hash, {
      status: 'INFEASIBLE',
      snapshotHash: snapshot!.hash,
      solverVersion: 'ortools-cpsat-9.15',
      seed: 42,
      candidates: [],
      failure: {
        category: 'ROOM_ALLOCATION_FAILURE',
        title: 'Room allocation could not finish',
        reason:
          'Computer Lab 1 was the only compatible lab for both ECE-A and ECE-B; no candidate could share it without a clash.',
        sections: ['ECE-A', 'ECE-B'],
        subject: 'Signals Lab',
        faculty: eceSnap.faculty[0].name,
        room: 'Computer Lab 1',
        period: 'All remaining lab periods',
        suggestions: [
          { label: 'Add another compatible lab for ECE', actionLabel: 'Open Resource Library', hrefSuffix: '/resources' },
          { label: 'Split Signals Lab into two shorter sessions', actionLabel: 'Open Blueprint', hrefSuffix: '/blueprint?step=2' },
          { label: 'Check Blueprint validation again', actionLabel: 'Review Validation', hrefSuffix: '/validate' },
        ],
      },
      partialAllocatedSections: [],
      partialFailedSections: ['ece_a'],
      logs: ['Stage 4 failed: Computer Lab 1 clash'],
    });

    const qEce = await generation.startGeneration(instId, actorId, 'priya@aditya.edu', eceProj._id, {
      alternatives: 3,
      priorities: {
        workloadBalance: 'High',
        studentGaps: 'Medium',
        evenDistribution: 'Medium',
        roomUtilization: 'Medium',
        labScheduling: 'High',
      },
      timeLimitMinutes: 2,
      notifyInApp: false,
      notifyEmail: false,
    });
    const failedEce = await generation.executeRunSynchronously(instId, qEce._id);
    expect(failedEce.status).toBe('Failed');
    expect(failedEce.stages[0]?.status).toBe('COMPLETED');
    expect(failedEce.stages[1]?.status).toBe('COMPLETED');
    expect(failedEce.stages[2]?.status).toBe('COMPLETED');
    expect(failedEce.stages[3]?.status).toBe('FAILED');
    expect(failedEce.stages[4]?.status).toBe('NOT_STARTED');
    expect(failedEce.failureDetail?.reason).toContain('Computer Lab 1');

    // Cancel test
    const qCancel = await generation.startGeneration(instId, actorId, 'priya@aditya.edu', eceProj._id, {
      alternatives: 2,
      priorities: {
        workloadBalance: 'High',
        studentGaps: 'Medium',
        evenDistribution: 'Medium',
        roomUtilization: 'Medium',
        labScheduling: 'High',
      },
      timeLimitMinutes: 2,
      notifyInApp: false,
      notifyEmail: false,
    });
    const cancelled = await generation.cancelRun(instId, actorId, qCancel._id);
    expect(cancelled.status).toBe('Cancelled');

    // ObjectStorage contract test
    const storage = new InMemoryObjectStorageAdapter();
    await storage.putObject('k1', 'hello');
    expect((await storage.getObject('k1'))?.toString('utf8')).toBe('hello');
    await storage.deleteObject('k1');
    expect(await storage.getObject('k1')).toBeNull();
  });
});
