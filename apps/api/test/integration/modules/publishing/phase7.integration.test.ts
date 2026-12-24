import 'reflect-metadata';
import type { INestApplication } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { MongoClient } from 'mongodb';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createTestAppModule } from '../../../support/create-test-app.js';
import { AUTH_TOKENS, type IMembershipRepository } from '../../../../src/modules/auth/index.js';
import { CORE_TOKENS } from '../../../../src/shared/application/interfaces/tokens.js';
import { FakeSolverAdapter } from '../../../support/solver-fake.adapter.js';
import { MONGO_CLIENT } from '../../../../src/infrastructure/database/database.module.js';
import { BlueprintService } from '../../../../src/modules/blueprint/application/services/blueprint.service.js';
import { GenerationService } from '../../../../src/modules/generation/application/services/generation.service.js';
import { ProjectsService } from '../../../../src/modules/projects/application/services/projects.service.js';
import { ResourceService } from '../../../../src/modules/resources/application/services/resource.service.js';
import { TimetableService } from '../../../../src/modules/timetables/application/services/timetable.service.js';
import { TIMETABLES_TOKENS, type IOccupancyIndex } from '../../../../src/modules/timetables/index.js';
import { PublishingService } from '../../../../src/modules/publishing/application/services/publishing.service.js';

const MONGO_URI =
  process.env.MONGO_URI ?? 'mongodb://127.0.0.1:27017/slotly_test_p7?replicaSet=rs0';
const REDIS_URL = process.env.REDIS_URL ?? 'redis://127.0.0.1:6379';

describe('Phase 7 Integration: Editor Ops, Redis Lua Race, Final Validation, Publish & Live Scopes', () => {
  let app: INestApplication;
  let mongo: MongoClient;
  let projects: ProjectsService;
  let resources: ResourceService;
  let blueprint: BlueprintService;
  let generation: GenerationService;
  let timetables: TimetableService;
  let publishing: PublishingService;
  let occupancy: IOccupancyIndex;
  let memberships: IMembershipRepository;

  const instId = 'inst_p7_test';
  const actorId = 'user_p7_designer';
  const principal = {
    userId: actorId,
    email: 'priya@aditya.edu',
    sessionId: 'sess_p7',
    institutionId: instId,
    role: 'DESIGNER' as const,
    platformRole: null,
    accountStatus: 'ACTIVE' as const,
    emailVerified: true,
    permVersion: 1,
  };

  beforeAll(async () => {
    process.env.MONGO_URI = MONGO_URI;
    process.env.REDIS_URL = REDIS_URL;

    app = await NestFactory.create(
      createTestAppModule({ solver: new FakeSolverAdapter() }),
      { logger: false },
    );
    await app.init();

    mongo = app.get(MONGO_CLIENT);
    await mongo.db().dropDatabase();
    const _solver: FakeSolverAdapter = app.get(CORE_TOKENS.SOLVER);
    void _solver;

    projects = app.get(ProjectsService);
    resources = app.get(ResourceService);
    blueprint = app.get(BlueprintService);
    generation = app.get(GenerationService);
    timetables = app.get(TimetableService);
    publishing = app.get(PublishingService);
    occupancy = app.get(TIMETABLES_TOKENS.OCCUPANCY_INDEX);
    memberships = app.get(AUTH_TOKENS.MEMBERSHIP_REPO);
  });

  afterAll(async () => {
    await app?.close();
  });

  it('enforces Redis Lua atomic move race, locked cells, durable final validation, immutable publish, and role-scoped live reads', async () => {
    const sub1 = await resources.createSubject(principal, instId, {
      code: 'CS701',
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
      code: 'CS702',
      name: 'OS',
      credits: 4,
      periodsPerWeek: 2,
      sessionsPerWeek: 2,
      consecutivePeriods: 1,
      requiredRoomType: 'CLASSROOM',
      requiredEquipment: [],
      eligibleFacultyIds: [],
    });
    const facRao = await resources.createFaculty(principal, instId, {
      facultyId: 'FAC-P7-1',
      name: 'Dr. Anand Rao',
      department: 'CSE',
      qualifiedSubjectIds: [sub1._id, sub2._id],
      workload: { minPeriods: 4, maxPeriods: 20 },
      unavailableCells: [],
      loginUserId: 'user_p7_faculty',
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

    await blueprint.submitOps(principal, instId, proj.blueprintId, 0, [
      { opId: 'b1', schemaVersion: 1, actorId, type: 'addSection', sectionId: 'sec_a', name: 'CSE-A', strength: 60 },
      { opId: 'b2', schemaVersion: 1, actorId, type: 'addSection', sectionId: 'sec_b', name: 'CSE-B', strength: 58 },
      { opId: 'b3', schemaVersion: 1, actorId, type: 'setFixedRoom', sectionId: 'sec_a', roomId: room1.room._id },
      { opId: 'b4', schemaVersion: 1, actorId, type: 'setFixedRoom', sectionId: 'sec_b', roomId: room2.room._id },
      {
        opId: 'b5',
        schemaVersion: 1,
        actorId,
        type: 'addSubject',
        subjectId: sub1._id,
        code: 'CS701',
        name: 'DBMS',
        periodsPerWeek: 2,
        consecutivePeriods: 1,
        requiredRoomType: 'CLASSROOM',
        requiredEquipment: [],
        isRequired: true,
      },
      { opId: 'b5f', schemaVersion: 1, actorId, type: 'assignFaculty', subjectId: sub1._id, facultyId: facRao._id },
      {
        opId: 'b6',
        schemaVersion: 1,
        actorId,
        type: 'addSubject',
        subjectId: sub2._id,
        code: 'CS702',
        name: 'OS',
        periodsPerWeek: 2,
        consecutivePeriods: 1,
        requiredRoomType: 'CLASSROOM',
        requiredEquipment: [],
        isRequired: true,
      },
      { opId: 'b6f', schemaVersion: 1, actorId, type: 'assignFaculty', subjectId: sub2._id, facultyId: facRao._id },
    ]);

    const q = await generation.startGeneration(instId, actorId, 'priya@aditya.edu', proj._id, {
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
      seed: 42,
    });
    const completed = await generation.executeRunSynchronously(instId, q._id);
    const optA = completed.alternatives.find((a) => a.valid)!;

    // Open Option A as Draft
    const draft = await generation.openOptionInEditor(instId, actorId, proj._id, completed._id, optA.id);
    expect(draft.status).toBe('Draft');

    // Lua atomic race test: two concurrent moves to the exact same slot (Mon P6) for the same faculty
    await occupancy.seedFromGrid(draft._id, draft.rev, draft.cells);
    const cellA = draft.cells.find((c) => c.sectionId === 'sec_a')!;
    const cellB = draft.cells.find((c) => c.sectionId === 'sec_b')!;
    const [r1, r2] = await Promise.all([
      occupancy.atomicMoveCheckAndCommit(draft._id, draft.rev, {
        facultyId: cellA.facultyId,
        roomId: cellA.roomId,
        sectionId: cellA.sectionId,
        fromSlot: `${cellA.day}::${cellA.period}`,
        toSlot: 'Fri::6',
      }),
      occupancy.atomicMoveCheckAndCommit(draft._id, draft.rev, {
        facultyId: cellB.facultyId,
        roomId: cellB.roomId,
        sectionId: cellB.sectionId,
        fromSlot: `${cellB.day}::${cellB.period}`,
        toSlot: 'Fri::6',
      }),
    ]);
    const successes = [r1, r2].filter((r) => r.ok);
    const failures = [r1, r2].filter((r) => !r.ok);
    expect(successes.length).toBe(1);
    expect(failures.length).toBe(1);

    // Clear Redis occupancy to prove Final Validation reads durable MongoDB data!
    await occupancy.clearDraft(draft._id);

    // Lock cell, then verify locked cell cannot be moved
    const lockRes = await timetables.submitOps(principal, instId, draft._id, draft.rev, [
      {
        opId: 'lock_1',
        schemaVersion: 1,
        actorId,
        type: 'lockCell',
        target: { sectionId: cellA.sectionId, day: cellA.day, period: cellA.period },
      },
    ]);
    expect(lockRes.rev).toBe(draft.rev + 1);

    await expect(
      timetables.submitOps(principal, instId, draft._id, lockRes.rev, [
        {
          opId: 'move_locked',
          schemaVersion: 1,
          actorId,
          type: 'moveCell',
          from: { sectionId: cellA.sectionId, day: cellA.day, period: cellA.period },
          to: { sectionId: cellA.sectionId, day: 'Sat', period: 6 },
        },
      ]),
    ).rejects.toThrow(/Locked/);

    // Final validation & Save version
    const finalCheck = await timetables.finalValidation(instId, draft._id);
    expect(finalCheck.valid).toBe(true);
    expect(finalCheck.errors).toBe(0);
    expect(finalCheck.summary.lockedSlots).toBe(1);

    const validated = await timetables.saveVersion(instId, actorId, draft._id, {
      name: 'Optimised',
      note: 'Balanced load',
      publishAfterSaving: false,
    });
    expect(validated.status).toBe('Validated');

    // Validated version is immutable
    await expect(
      timetables.submitOps(principal, instId, validated._id, validated.rev, [
        {
          opId: 'mutate_val',
          schemaVersion: 1,
          actorId,
          type: 'unlockCell',
          target: { sectionId: cellA.sectionId, day: cellA.day, period: cellA.period },
        },
      ]),
    ).rejects.toThrow(/immutable/i);

    // Publish version
    const pubRes = await publishing.publishVersion(
      instId,
      actorId,
      'Priya R.',
      proj._id,
      validated._id,
    );
    expect(pubRes.version?.status).toBe('Published');

    // Published version is immutable
    await expect(
      timetables.submitOps(principal, instId, validated._id, validated.rev, [
        {
          opId: 'mutate_pub',
          schemaVersion: 1,
          actorId,
          type: 'unlockCell',
          target: { sectionId: cellA.sectionId, day: cellA.day, period: cellA.period },
        },
      ]),
    ).rejects.toThrow(/immutable/i);

    // Public link enable + read + revoke
    const link = await publishing.togglePublicLink(instId, actorId, proj._id, validated._id, {
      enabled: true,
      scope: 'WHOLE_INSTITUTION',
    });
    expect(link.token).toBeTruthy();
    const pubView = await publishing.getPublicByToken(link.token!);
    expect(pubView.cells.length).toBe(optA.cells.length);
    await publishing.togglePublicLink(instId, actorId, proj._id, validated._id, {
      enabled: false,
      scope: 'WHOLE_INSTITUTION',
    });
    await expect(publishing.getPublicByToken(link.token!)).rejects.toThrow(/not found/i);

    // Role-scoped live reads + ID-guessing rejection
    await memberships.insert(instId, {
      userId: 'user_p7_student',
      role: 'STUDENT',
      status: 'ACTIVE',
      scope: { sectionIds: ['sec_a'] },
    });
    await memberships.insert(instId, {
      userId: 'user_p7_faculty',
      role: 'FACULTY',
      status: 'ACTIVE',
      scope: {},
    });
    await memberships.insert(instId, {
      userId: 'user_p7_viewer',
      role: 'VIEWER',
      status: 'ACTIVE',
      scope: { sectionIds: ['sec_a'] },
    });

    const studentLive = await publishing.getStudentLive(instId, 'user_p7_student');
    expect(studentLive.projects[0]?.cells.every((c) => c.sectionId === 'sec_a')).toBe(true);
    await expect(
      publishing.getStudentLive(instId, 'user_p7_student', 'sec_b'),
    ).rejects.toThrow(/own section/i);

    const facultyLive = await publishing.getFacultyLive(instId, 'user_p7_faculty');
    expect(facultyLive.cells.length).toBeGreaterThan(0);
    await expect(
      publishing.getFacultyLive(instId, 'user_p7_faculty', 'fac_other'),
    ).rejects.toThrow(/own classes/i);

    const viewerLive = await publishing.getViewerLive(instId, 'user_p7_viewer');
    expect(viewerLive.projects[0]?.cells.every((c) => c.sectionId === 'sec_a')).toBe(true);
    await expect(
      publishing.getViewerLive(instId, 'user_p7_viewer', 'proj_unpublished'),
    ).rejects.toThrow(/published/i);

    // Excel export
    const { buffer } = await timetables.exportWorkbook(instId, proj._id, validated._id);
    expect(buffer.subarray(0, 2).toString('utf8')).toBe('PK');
  });
});
