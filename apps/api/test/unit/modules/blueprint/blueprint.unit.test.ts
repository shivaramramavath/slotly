import { describe, expect, it } from 'vitest';
import { createEmptyBlueprintState } from '@slotly/ops';
import type { ValidationSnapshot } from '@slotly/validation';
import { proposeFacultyAssignments } from '../../../../src/modules/blueprint/domain/auto-assign.service.js';

describe('AutoAssignService property tests', () => {
  it('never proposes an unqualified, archived, or overloaded/unavailable faculty', () => {
    const snapshot: ValidationSnapshot = {
      faculty: [
        {
          id: 'fac_unqual',
          facultyId: 'F1',
          name: 'Unqualified',
          department: 'CSE',
          qualifiedSubjectIds: [],
          maxPeriods: 20,
          unavailableCount: 0,
          archived: false,
        },
        {
          id: 'fac_arch',
          facultyId: 'F2',
          name: 'Archived',
          department: 'CSE',
          qualifiedSubjectIds: ['sub_1'],
          maxPeriods: 20,
          unavailableCount: 0,
          archived: true,
        },
        {
          id: 'fac_unavail',
          facultyId: 'F3',
          name: 'Unavailable',
          department: 'CSE',
          qualifiedSubjectIds: ['sub_1'],
          maxPeriods: 20,
          unavailableCount: 35,
          archived: false,
        },
        {
          id: 'fac_ok',
          facultyId: 'F4',
          name: 'Mr. Ravi',
          department: 'CSE',
          qualifiedSubjectIds: ['sub_1'],
          maxPeriods: 20,
          unavailableCount: 1,
          archived: false,
        },
      ],
      subjects: [
        {
          id: 'sub_1',
          code: 'CS-301',
          name: 'Mathematics',
          requiredRoomType: 'classroom',
          requiredEquipment: [],
          archived: false,
        },
        {
          id: 'sub_none',
          code: 'CS-399',
          name: 'Cloud Computing',
          requiredRoomType: 'classroom',
          requiredEquipment: [],
          archived: false,
        },
      ],
      rooms: [],
    };

    const state = createEmptyBlueprintState();
    state.subjects = [
      {
        subjectId: 'sub_1',
        code: 'CS-301',
        name: 'Mathematics',
        periodsPerWeek: 4,
        consecutivePeriods: 1,
        requiredRoomType: 'classroom',
        requiredEquipment: [],
        isRequired: true,
        assignedFacultyId: null,
        assignedRoomId: null,
        electiveGroup: null,
      },
      {
        subjectId: 'sub_none',
        code: 'CS-399',
        name: 'Cloud Computing',
        periodsPerWeek: 3,
        consecutivePeriods: 1,
        requiredRoomType: 'classroom',
        requiredEquipment: [],
        isRequired: true,
        assignedFacultyId: null,
        assignedRoomId: null,
        electiveGroup: null,
      },
    ];

    const proposals = proposeFacultyAssignments(snapshot, state, 36);
    const math = proposals.find((p) => p.subjectId === 'sub_1');
    const cloud = proposals.find((p) => p.subjectId === 'sub_none');

    expect(math?.status).toBe('proposed');
    expect(math?.facultyId).toBe('fac_ok');
    expect(math?.reason).toContain('qualified, available, 0 of 20 periods used');

    expect(cloud?.status).toBe('required');
    expect(cloud?.facultyId).toBeNull();
  });
});
