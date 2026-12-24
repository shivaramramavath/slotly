import { BadRequestException, ConflictException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { InMemoryCache } from '../../../support/cache-inmemory.adapter.js';
import { FakeClock } from '../../../support/clock.fake.js';
import { FakeIdGenerator } from '../../../support/id-generator.fake.js';
import { InMemoryOutbox } from '../../../support/outbox.inmemory.js';
import { createDefaultTimetableDefaults, getLevelPreset } from '../../../../src/modules/structure/domain/structure.rules.js';
import { ResourceQualificationService } from '../../../../src/modules/resources/application/use-cases/resource-qualification/resource-qualification.service.js';
import { ResourceService } from '../../../../src/modules/resources/application/services/resource.service.js';
import { parseCsvText } from '../../../../src/modules/resources/domain/csv-parser.js';
import {
  deriveFacultyStatus,
  periodsToApproxHours,
  validateRestoreReadiness,
  validateRoomDomainRules,
  validateSubjectSchedule,
} from '../../../../src/modules/resources/domain/resource.rules.js';
import { ResourceCacheP0 } from '../../../../src/modules/resources/infrastructure/cache/resource-cache.js';

describe('Phase 3 unit tests: resource domain rules, CSV fuzzing & P0 cache CAS', () => {
  it('computes workload hours and derived faculty status', () => {
    expect(periodsToApproxHours(20, 50)).toBe(17);
    expect(
      deriveFacultyStatus(
        { archivedAt: null, workload: { maxPeriods: 20 }, unavailableCells: [] },
        17,
      ),
    ).toBe('near_limit');
    expect(
      deriveFacultyStatus(
        { archivedAt: new Date(), workload: { maxPeriods: 20 }, unavailableCells: [] },
        0,
      ),
    ).toBe('archived');
  });

  it('enforces subject sessions x consecutive == periodsPerWeek', () => {
    expect(validateSubjectSchedule(2, 2, 1)).toBeNull();
    expect(validateSubjectSchedule(4, 2, 1)).toContain('must equal');
  });

  it('enforces faculty room non-teaching rule and strength vs capacity warning', () => {
    const facRoomCheck = validateRoomDomainRules({
      type: 'faculty_room',
      capacity: 12,
      fixedForSectionId: 'sec_cse_a',
      roomName: 'Staff Room 2',
    });
    expect(facRoomCheck.error).toContain('Faculty rooms are never used for teaching');

    const capWarn = validateRoomDomainRules({
      type: 'classroom',
      capacity: 60,
      fixedForSectionId: 'sec_cse_a',
      sectionStrength: 62,
      roomName: 'Room 101',
      sectionName: 'CSE-A',
    });
    expect(capWarn.error).toBeNull();
    expect(capWarn.warnings[0]).toContain('CSE-A strength (62) exceeds Room 101 capacity (60)');
  });

  it('warns on 5-day availability during restore', () => {
    const res = validateRestoreReadiness({
      department: 'CSE',
      unavailableCells: [{ day: 'Mon', slotId: 'p1' }],
      structure: {
        _id: 's1',
        institutionId: 'inst_1',
        v: 1,
        deletedAt: null,
        createdAt: new Date(),
        updatedAt: new Date(),
        defaultsVersion: 1,
        type: 'College',
        academicYear: '2026-2027',
        currentTerm: 'Autumn 2026',
        yearOfStudyLabel: '1st to 4th',
        semesterLabel: '1 to 8',
        levels: getLevelPreset('College'),
        nodes: [{ id: 'd1', parentId: null, levelKey: 'department', name: 'CSE', code: 'CSE' }],
        timetableDefaults: createDefaultTimetableDefaults(),
      },
    });
    expect(res.checks.some((c) => c.status === 'warning' && c.label.includes('5-day'))).toBe(true);
  });

  it('property test: random messy CSVs never crash parseCsvText', () => {
    const samples = [
      '',
      '\uFEFF"a,b",c\r\n"1""2",3\n',
      'h1,h2,h3\nonly_one\n1,2,3,4,5\n',
      '"unclosed quote,col2\nval1,val2',
      ',,,\n,,,',
    ];
    for (let i = 0; i < 45; i += 1) {
      const len = (i * 17) % 120;
      let messy = 'col1,col2\n';
      for (let j = 0; j < len; j += 1) {
        messy += ['"', ',', '\n', '\r', 'a', '1', ' '][(i + j) % 7];
      }
      samples.push(messy);
    }
    for (const s of samples) {
      const parsed = parseCsvText(s);
      expect(Array.isArray(parsed.headers)).toBe(true);
      expect(Array.isArray(parsed.rows)).toBe(true);
    }
  });

  it('cache CAS never regresses and enqueues cache.repair on stale write', async () => {
    const cache = new InMemoryCache(new FakeClock());
    const outbox = new InMemoryOutbox(new FakeIdGenerator(), new FakeClock());
    const resCache = new ResourceCacheP0(cache, outbox);

    const baseFac = {
      _id: 'fac_1',
      institutionId: 'inst_1',
      kind: 'faculty' as const,
      facultyId: 'FAC-0112',
      name: 'Dr. Rao',
      email: 'rao@aditya.edu',
      department: 'CSE',
      designation: 'Prof',
      qualifiedSubjectIds: [],
      workload: { maxPeriods: 20 },
      unavailableCells: [],
      loginUserId: null,
      archivedAt: null,
      createdBy: 'u1',
      v: 1,
      deletedAt: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    await resCache.syncAfterWrite('inst_1', 'faculty', baseFac, 0);
    // Simulate concurrent stale writer with expectedPrevV=0
    await resCache.syncAfterWrite('inst_1', 'faculty', { ...baseFac, v: 2, name: 'Stale' }, 0);

    const entry = await cache.get<typeof baseFac>('inst:inst_1:fac:fac_1');
    expect(entry?.v).toBe(1);
    expect(entry?.value.name).toBe('Dr. Rao');

    const repairs = await outbox.claimBatch(10);
    expect(repairs).toHaveLength(1);
    expect(repairs[0]?.topic).toBe('cache.repair');
  });

  it('ResourceService updateFaculty, duplicateSubject, and updateRoom enforce rules & CAS', async () => {
    const fac = {
      _id: 'fac_1',
      institutionId: 'inst_1',
      kind: 'faculty' as const,
      facultyId: 'FAC-100',
      name: 'Faculty One',
      email: 'f1@inst.edu',
      department: 'CSE',
      designation: 'Prof',
      qualifiedSubjectIds: [],
      workload: { maxPeriods: 20 },
      unavailableCells: [],
      loginUserId: null,
      archivedAt: null,
      createdBy: 'u1',
      v: 1,
      deletedAt: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    const sub = {
      _id: 'sub_1',
      institutionId: 'inst_1',
      kind: 'subject' as const,
      name: 'Algorithms',
      code: 'CS201',
      department: 'CSE',
      programScope: 'All',
      yearOfStudy: 'All',
      semester: 'All',
      type: 'theory' as const,
      periodsPerWeek: 4,
      consecutivePeriods: 1,
      sessionsPerWeek: 4,
      requiredRoomType: 'classroom' as const,
      requiredEquipment: [],
      eligibleFacultyIds: [],
      archivedAt: null,
      createdBy: 'u1',
      v: 1,
      deletedAt: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    const room = {
      _id: 'room_1',
      institutionId: 'inst_1',
      kind: 'room' as const,
      name: 'Room 101',
      number: '101',
      building: 'Main',
      floor: '1',
      capacity: 60,
      ownerDepartment: 'CSE',
      type: 'classroom' as const,
      equipment: [],
      unavailableCells: [],
      fixedForSectionId: null,
      fixedForTerm: null,
      archivedAt: null,
      createdBy: 'u1',
      v: 1,
      deletedAt: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    const repo = {
      findById: vi.fn(async (_inst: string, kind: string, id: string) => {
        if (kind === 'faculty' && id === 'fac_1') return fac;
        if (kind === 'subject' && id === 'sub_1') return sub;
        if (kind === 'room' && id === 'room_1') return room;
        return null;
      }),
      findFacultyByFacultyId: vi.fn(async () => null),
      findSubjectByCodeScope: vi.fn(async () => null),
      findRoomByBuildingNumber: vi.fn(async () => null),
      findRoomByFixedSection: vi.fn(async () => null),
      insert: vi.fn(async (_inst: string, _kind: string, doc: Record<string, unknown>) => ({
        ...doc,
        _id: 'sub_copy',
        institutionId: 'inst_1',
        v: 1,
        deletedAt: null,
        createdAt: new Date(),
        updatedAt: new Date(),
      })),
      updateWithVersion: vi.fn(
        async (_inst: string, kind: string, id: string, expectedV: number, patch: Record<string, unknown>) => {
          if (expectedV !== 1) return null;
          const base = kind === 'faculty' ? fac : kind === 'subject' ? sub : room;
          if (base._id !== id) return null;
          return { ...base, ...patch, v: 2 };
        },
      ),
    };
    const cache = {
      getById: vi.fn(async (_i: string, _k: string, _id: string, loader: () => Promise<unknown>) => loader()),
      syncAfterWrite: vi.fn(async () => undefined),
      tombstone: vi.fn(async () => undefined),
    };
    const audit = { record: vi.fn(async () => undefined) };
    const clock = new FakeClock();
    const svc = new ResourceService(
      repo as never,
      cache as never,
      audit as never,
      clock,
      { getOrCreate: vi.fn(async () => ({ nodes: [], timetableDefaults: createDefaultTimetableDefaults() })) } as never,
      {} as never,
      {
        validateQualifiedSubjectIds: vi.fn(async (_i: string, ids: string[]) => ids),
        syncSubjectEligibilityFromFaculty: vi.fn(async () => ({ added: [], removed: [] })),
        syncFacultyFromSubjectEligibility: vi.fn(async () => undefined),
      } as never,
    );
    const principal = { userId: 'u1', email: 'u1@inst.edu', role: 'DESIGNER', institutionId: 'inst_1', platformRole: null, permVersion: 1 };

    const updatedFac = await svc.updateFaculty(principal, 'inst_1', 'fac_1', {
      name: 'Faculty One Updated',
      expectedV: 1,
    });
    expect(updatedFac.v).toBe(2);

    await expect(
      svc.updateFaculty(principal, 'inst_1', 'fac_1', { name: 'Stale', expectedV: 99 }),
    ).rejects.toThrowError(ConflictException);

    const dupSub = await svc.duplicateSubject(principal, 'inst_1', 'sub_1');
    expect(dupSub.code).toBe('CS201-COPY');

    await expect(
      svc.updateSubject(principal, 'inst_1', 'sub_1', { periodsPerWeek: 5, consecutivePeriods: 2, sessionsPerWeek: 2 }),
    ).rejects.toThrowError(BadRequestException);

    await expect(
      svc.updateRoom(principal, 'inst_1', 'room_1', { type: 'faculty_room', fixedForSectionId: 'sec_1' }),
    ).rejects.toThrowError(BadRequestException);
  });

  it('enforces single-source-of-truth qualification rules, archived check, and sync', async () => {
    const subjects = new Map<string, Record<string, unknown>>([
      [
        'sub_active',
        {
          _id: 'sub_active',
          institutionId: 'inst_1',
          kind: 'subject',
          code: 'CS101',
          name: 'Algorithms',
          department: 'CSE',
          programScope: 'All',
          yearOfStudy: 'All',
          semester: 'Sem 3',
          type: 'theory',
          periodsPerWeek: 4,
          eligibleFacultyIds: [],
          archivedAt: null,
          v: 1,
        },
      ],
      [
        'sub_arch',
        {
          _id: 'sub_arch',
          institutionId: 'inst_1',
          kind: 'subject',
          code: 'CS000',
          name: 'Legacy',
          department: 'CSE',
          programScope: 'All',
          yearOfStudy: 'All',
          semester: 'Sem 1',
          type: 'theory',
          periodsPerWeek: 2,
          eligibleFacultyIds: [],
          archivedAt: new Date(),
          v: 1,
        },
      ],
    ]);
    const faculties = new Map<string, Record<string, unknown>>([
      [
        'fac_1',
        {
          _id: 'fac_1',
          institutionId: 'inst_1',
          kind: 'faculty',
          facultyId: 'FAC-001',
          name: 'Dr. Rao',
          email: 'rao@inst.edu',
          qualifiedSubjectIds: [],
          v: 1,
        },
      ],
    ]);

    const repo = {
      findById: vi.fn(async (_inst: string, kind: string, id: string) =>
        kind === 'subject' ? (subjects.get(id) ?? null) : (faculties.get(id) ?? null),
      ),
      findFacultyByFacultyId: vi.fn(async (_inst: string, fId: string) =>
        Array.from(faculties.values()).find((f) => f.facultyId === fId) ?? null,
      ),
      updateWithVersion: vi.fn(
        async (_inst: string, kind: string, id: string, expectedV: number, patch: Record<string, unknown>) => {
          const map = kind === 'subject' ? subjects : faculties;
          const cur = map.get(id);
          if (!cur || cur.v !== expectedV) return null;
          const next = { ...cur, ...patch, v: expectedV + 1 };
          map.set(id, next);
          return next;
        },
      ),
    };
    const cache = { syncAfterWrite: vi.fn(async () => undefined) };
    const usage = {
      getQualificationRemovalImpact: vi.fn(async () => ({
        affectedDrafts: [
          {
            projectId: 'proj_1',
            projectName: 'Autumn 2026',
            status: 'DRAFT',
            sectionNames: ['CSE-A'],
            periodsPerWeek: 4,
          },
        ],
        publishedCount: 1,
      })),
      markDraftsForQualificationReview: vi.fn(async () => undefined),
    };
    const audit = { record: vi.fn(async () => undefined) };
    const eventBus = { publish: vi.fn(async () => undefined) };

    const qualSvc = new ResourceQualificationService(
      repo as never,
      cache as never,
      usage as never,
      audit as never,
      eventBus as never,
    );

    // Rejects adding an archived subject
    await expect(
      qualSvc.validateQualifiedSubjectIds('inst_1', ['sub_arch']),
    ).rejects.toThrowError(BadRequestException);

    // Syncs eligibleFacultyIds when faculty qualifications update
    const principal = {
      userId: 'u1',
      email: 'u1@inst.edu',
      role: 'DESIGNER' as const,
      institutionId: 'inst_1',
      platformRole: null,
      permVersion: 1,
    };
    await qualSvc.updateQualifications(principal, 'inst_1', 'fac_1', ['sub_active'], 1);
    expect(subjects.get('sub_active')?.eligibleFacultyIds).toEqual(['fac_1']);
    expect(faculties.get('fac_1')?.qualifiedSubjectIds).toEqual(['sub_active']);

    // Check ID uniqueness returns existing owner's name
    const check = await qualSvc.checkFacultyIdAvailability('inst_1', 'FAC-001');
    expect(check).toEqual({ available: false, usedByName: 'Dr. Rao', usedById: 'fac_1' });

    // Removing qualification flags affected drafts without touching published
    await qualSvc.updateQualifications(principal, 'inst_1', 'fac_1', [], 2);
    expect(subjects.get('sub_active')?.eligibleFacultyIds).toEqual([]);
    expect(usage.markDraftsForQualificationReview).toHaveBeenCalledWith('inst_1', ['proj_1']);
  });
});
