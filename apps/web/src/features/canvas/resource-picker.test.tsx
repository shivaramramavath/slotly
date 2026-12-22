import * as React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { BlueprintDocumentState } from '@slotly/ops';
import type { ResourceRowDto } from '@/features/resources/api/resources.api';
import { ResourcePickerList } from './components/ResourcePickerList';
import {
  computeAutoFillOps,
  computeResourceCoverageWarnings,
  FacultyPickerAdapter,
  getAncestorInheritedIds,
  RoomsPickerAdapter,
  SubjectsPickerAdapter,
} from './model/resource-picker';

const baseState: BlueprintDocumentState = {
  rev: 1,
  curriculumSource: 'new',
  missingRequiredSubjects: [],
  overrides: {
    'nodeResources:inst': { facultyIds: ['fac_1'] },
    'nodeResources:sem_1': { roomIds: ['room_1'] },
  },
  layoutPositions: {},
  scope: {
    academicYear: '2026-27',
    term: 'Odd',
    semester: 'Sem 3',
    departmentIds: [],
    programIds: [],
    yearOfStudy: '2nd Year',
  },
  sections: [{ sectionId: 'sec_1', name: 'CSE-A', strength: 60, fixedRoomId: null, batches: [] }],
  subjects: [
    {
      subjectId: 'sub_1',
      code: 'CS301',
      name: 'Algorithms',
      periodsPerWeek: 4,
      consecutivePeriods: 1,
      requiredRoomType: 'classroom',
      requiredEquipment: [],
      isRequired: true,
      electiveGroup: null,
      assignedFacultyId: 'fac_1',
    },
  ],
  advanced: {},
  hierarchyNodes: [],
};

const sampleSubjects: ResourceRowDto[] = [
  { _id: 'sub_1', kind: 'subject', code: 'CS301', name: 'Algorithms', periodsPerWeek: 4, department: 'CSE', v: 1 },
  { _id: 'sub_2', kind: 'subject', code: 'EC201', name: 'Signals', periodsPerWeek: 3, department: 'ECE', v: 1 },
];

const sampleFaculty: ResourceRowDto[] = [
  {
    _id: 'fac_1',
    kind: 'faculty',
    name: 'Dr. Anand Rao',
    department: 'CSE',
    qualifiedSubjectIds: ['sub_1'],
    workload: { maxPeriods: 20 },
    v: 1,
  },
  {
    _id: 'fac_2',
    kind: 'faculty',
    name: 'Dr. Meera',
    department: 'ECE',
    qualifiedSubjectIds: ['sub_2'],
    workload: { maxPeriods: 18 },
    v: 1,
  },
];

const sampleRooms: ResourceRowDto[] = [
  { _id: 'room_1', kind: 'room', number: '101', name: 'Room 101', type: 'classroom', capacity: 60, department: 'CSE', v: 1 },
  { _id: 'room_2', kind: 'room', number: 'Lab-2', name: 'Lab 2', type: 'computer_lab', capacity: 40, department: 'CSE', v: 1 },
];

describe('ResourcePicker adapters and rules', () => {
  it('sorts selected items first and clears assignments when removing a subject or faculty', () => {
    const ops: Array<Record<string, unknown>> = [];
    const subAdapter = new SubjectsPickerAdapter(sampleSubjects, baseState, false, (op) => ops.push(op));

    const items = subAdapter.getItems({ search: '', department: '', roomType: '' });
    expect(items[0]?.id).toBe('sub_1');
    expect(items[0]?.selected).toBe(true);

    subAdapter.toggleItem('sub_1', false);
    expect(ops.some((o) => o.type === 'assignFaculty' && o.facultyId === null)).toBe(true);
    expect(ops.some((o) => o.type === 'removeSubject' && o.subjectId === 'sub_1')).toBe(true);

    const facOps: Array<Record<string, unknown>> = [];
    const facAdapter = new FacultyPickerAdapter(sampleFaculty, baseState, 'inst', new Set(), (op) => facOps.push(op));
    facAdapter.toggleItem('fac_1', false);
    expect(facOps.some((o) => o.type === 'assignFaculty' && o.facultyId === null)).toBe(true);
  });

  it('inherits parent resources on child nodes and marks them Inherited', () => {
    const inherited = getAncestorInheritedIds(
      'batch_1',
      [
        {
          id: 'inst',
          level: 'institution',
          parentId: null,
          label: 'Inst',
          summary: '',
          status: 'complete',
          progress: 100,
          blockingCount: 0,
          warningCount: 0,
          childCount: 1,
          optional: false,
        },
        {
          id: 'sem_1',
          level: 'semester',
          parentId: 'inst',
          label: 'Sem 1',
          summary: '',
          status: 'complete',
          progress: 100,
          blockingCount: 0,
          warningCount: 0,
          childCount: 1,
          optional: true,
        },
        {
          id: 'batch_1',
          level: 'batch',
          parentId: 'sem_1',
          label: 'Batch 1',
          summary: '',
          status: 'complete',
          progress: 100,
          blockingCount: 0,
          warningCount: 0,
          childCount: 0,
          optional: true,
        },
      ],
      baseState.overrides,
    );
    expect(inherited.facultyIds.has('fac_1')).toBe(true);
    expect(inherited.roomIds.has('room_1')).toBe(true);

    const roomAdapter = new RoomsPickerAdapter(
      sampleRooms,
      baseState,
      'batch_1',
      inherited.roomIds,
      vi.fn(),
      'batch',
    );
    const html = renderToStaticMarkup(<ResourcePickerList adapter={roomAdapter} />);
    expect(html).toContain('Inherited');
    expect(html).toContain('Room 101');
  });

  it('computes coverage warnings when selected faculty cannot cover weekly periods', () => {
    const warnings = computeResourceCoverageWarnings(
      {
        ...baseState,
        subjects: [
          { ...baseState.subjects[0]!, periodsPerWeek: 25 },
        ],
      },
      ['fac_1'],
      ['room_1'],
      sampleFaculty,
      sampleRooms,
    );
    expect(warnings.some((w) => w.includes('Selected faculty capacity'))).toBe(true);
  });

  it('auto-fills unpinned subjects preferring node department first', () => {
    const unpinnedState: BlueprintDocumentState = {
      ...baseState,
      subjects: [
        { ...baseState.subjects[0]!, assignedFacultyId: null },
      ],
    };
    const ops = computeAutoFillOps(unpinnedState, sampleFaculty, sampleRooms, 'CSE');
    expect(ops).toContainEqual({ type: 'assignFaculty', subjectId: 'sub_1', id: 'fac_1' });
    expect(ops).toHaveLength(1);
  });
});
