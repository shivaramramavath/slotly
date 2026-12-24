import { describe, expect, it } from 'vitest';
import type { InstitutionType } from '@slotly/contracts';
import { AbilityFactory } from '../../../../src/modules/auth/domain/ability.factory.js';
import { buildRolesMatrixFromCasl } from '../../../../src/modules/auth/domain/roles-matrix.js';
import {
  computeDefaultsDiff,
  createDefaultTimetableDefaults,
  getLevelPreset,
  recalculateTimings,
  validateStructureLevels,
  validateTimings,
} from '../../../../src/modules/structure/domain/structure.rules.js';

describe('Phase 2 unit tests: Structure rules, timings & CASL matrix', () => {
  it('validates level presets across all 6 institution types', () => {
    const types: InstitutionType[] = [
      'University',
      'College',
      'School',
      'Coaching Centre',
      'Sections Only',
      'Custom',
    ];
    for (const type of types) {
      const preset = getLevelPreset(type);
      expect(validateStructureLevels(type, preset)).toBeNull();
    }

    // Disabling required unit fails validation
    const school = getLevelPreset('School').map((l) =>
      l.key === 'section' ? { ...l, enabled: false } : l,
    );
    expect(validateStructureLevels('School', school)).toContain('Section');

    const coaching = getLevelPreset('Coaching Centre').map((l) =>
      l.key === 'batch' ? { ...l, enabled: false } : l,
    );
    expect(validateStructureLevels('Coaching Centre', coaching)).toContain('Batch');
  });

  it('recalculates later timings when earlier slot or dayStart changes', () => {
    const recalced = recalculateTimings('08:30', [
      { id: 'p1', type: 'period', label: 'P1', durationMinutes: 45 },
      { id: 'b1', type: 'break', label: 'Break', durationMinutes: 15 },
      { id: 'p2', type: 'period', label: 'P2', durationMinutes: 45 },
    ]);

    expect(recalced[0]?.startTime).toBe('08:30');
    expect(recalced[0]?.endTime).toBe('09:15');
    expect(recalced[1]?.startTime).toBe('09:15');
    expect(recalced[1]?.endTime).toBe('09:30');
    expect(recalced[2]?.startTime).toBe('09:30');
    expect(recalced[2]?.endTime).toBe('10:15');

    const defaults = createDefaultTimetableDefaults();
    expect(defaults.workingDays).not.toContain('Sun');
    expect(validateTimings(defaults)).toBeNull();

    expect(
      validateTimings({
        ...defaults,
        workingDays: [],
      }),
    ).toContain('working day');
  });

  it('computes exact before/after diff for defaults', () => {
    const before = createDefaultTimetableDefaults();
    const after = { ...before, periodsPerDay: 7 };
    const diff = computeDefaultsDiff(before, after);
    const periodsRow = diff.find((d) => d.field === 'Periods per day');
    expect(periodsRow).toEqual({
      field: 'Periods per day',
      before: '6',
      after: '7',
      changed: true,
    });
  });

  it('keeps Roles matrix strictly in sync with CASL AbilityFactory', () => {
    const factory = new AbilityFactory();
    const matrix = buildRolesMatrixFromCasl();
    const designerAbility = factory.createForPrincipal({
      userId: 'u1',
      email: 'd@inst.edu',
      platformRole: null,
      institutionId: 'inst_1',
      role: 'DESIGNER',
      permVersion: 1,
      sessionId: 's1',
      accountStatus: 'ACTIVE',
      emailVerified: true,
    });
    const superAdminAbility = factory.createForPrincipal({
      userId: 'u2',
      email: 'sa@slotly.app',
      platformRole: 'SUPER_ADMIN',
      institutionId: null,
      role: 'SUPER_ADMIN',
      permVersion: 1,
      sessionId: 's2',
      accountStatus: 'ACTIVE',
      emailVerified: true,
    });

    for (const row of matrix) {
      expect(row.permissions.DESIGNER).toBe(designerAbility.can(row.action, row.subject));
      expect(row.permissions.SUPER_ADMIN).toBe(
        superAdminAbility.can(row.action, row.subject),
      );
    }

    const timetableRow = matrix.find((r) => r.subject === 'Timetable');
    expect(timetableRow?.permissions.SUPER_ADMIN).toBe(false);
    expect(timetableRow?.permissions.DESIGNER).toBe(true);
  });
});
