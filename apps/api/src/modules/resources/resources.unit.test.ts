import { describe, expect, it } from 'vitest';
import { InMemoryCache } from '../../../test/support/cache-inmemory.adapter.js';
import { FakeClock } from '../../../test/support/clock.fake.js';
import { FakeIdGenerator } from '../../../test/support/id-generator.fake.js';
import { InMemoryOutbox } from '../../../test/support/outbox.inmemory.js';
import { createDefaultTimetableDefaults, getLevelPreset } from '../structure/domain/structure.rules.js';
import { parseCsvText } from './domain/csv-parser.js';
import {
  deriveFacultyStatus,
  periodsToApproxHours,
  validateRestoreReadiness,
  validateRoomDomainRules,
  validateSubjectSchedule,
} from './domain/resource.rules.js';
import { ResourceCacheP0 } from './infrastructure/resource-cache.js';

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
});
