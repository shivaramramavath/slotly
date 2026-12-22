import * as React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { BlueprintDocumentState } from '@slotly/ops';
import { RightInspector } from './components/RightInspector';
import {
  computeSetupChecklist,
  CONSTRAINT_DEFINITIONS,
  evaluateConstraintConflicts,
  runBlueprintChecks,
} from './model/inspector-models';

const baseState: BlueprintDocumentState = {
  rev: 1,
  curriculumSource: 'new',
  missingRequiredSubjects: [],
  overrides: {},
  layoutPositions: {},
  scope: {
    academicYear: '2026-2027',
    term: 'Spring 2027',
    semester: '4th Semester',
    departmentIds: [],
    programIds: [],
    yearOfStudy: '2nd Year',
  },
  sections: [{ sectionId: 'sec_1', name: 'IT-A', strength: 60, fixedRoomId: null, batches: [] }],
  subjects: [
    {
      subjectId: 'sub_1',
      code: 'IT401',
      name: 'Networks Lab',
      periodsPerWeek: 2,
      consecutivePeriods: 2,
      requiredRoomType: 'computer_lab',
      requiredEquipment: [],
      isRequired: true,
      electiveGroup: null,
      assignedFacultyId: null,
    },
  ],
  advanced: {
    maxTeachingPeriodsPerDay: 5,
    maxConsecutivePeriods: 3,
    minBreakBetweenSessions: 1,
    maxPeriodsPerSectionPerDay: 6,
  },
  hierarchyNodes: [],
};

describe('inspector constraint and check models', () => {
  it('detects constraint conflicts when consecutive > daily faculty limit', () => {
    const conflictState: BlueprintDocumentState = {
      ...baseState,
      advanced: {
        maxTeachingPeriodsPerDay: 2,
        maxConsecutivePeriods: 4,
        minBreakBetweenSessions: 1,
        maxPeriodsPerSectionPerDay: 6,
      },
    };
    const conflicts = evaluateConstraintConflicts(conflictState, 'inst');
    expect(conflicts.some((c) => c.includes('exceeds daily faculty teaching limit'))).toBe(true);
  });

  it('evaluates blocking and warning checks with fix targets', () => {
    const checks = runBlueprintChecks({
      state: baseState,
      nodeId: 'sem_1',
      nodeLevel: 'semester',
      selectedFacultyIds: [],
      selectedRoomIds: [],
      facultyList: [],
      roomList: [],
    });
    expect(checks.some((c) => c.severity === 'blocking' && c.title.includes('No faculty assigned'))).toBe(true);
    expect(checks.some((c) => c.severity === 'warning' && c.title.includes('Missing room allocation'))).toBe(true);
  });

  it('computes setup checklist and constraint definitions', () => {
    const list = computeSetupChecklist(baseState);
    expect(list.find((s) => s.id === 'sections')?.done).toBe(true);
    expect(list.find((s) => s.id === 'faculty')?.done).toBe(false);
    expect(CONSTRAINT_DEFINITIONS.map((d) => d.label)).toContain(
      'Teaching periods per faculty per day',
    );
  });
});

describe('RightInspector General, Constraints, and Checks tabs', () => {
  const commonProps = {
    projectId: 'proj_1',
    collapsed: false,
    selectedNode: {
      id: 'inst',
      level: 'institution' as const,
      parentId: null,
      label: 'Aditya Institute',
      summary: '1 section · 1 subject',
      status: 'attention' as const,
      progress: 50,
      blockingCount: 1,
      warningCount: 1,
      childCount: 1,
      optional: false,
    },
    allNodes: [],
    state: baseState,
    issueCount: 2,
    facultyList: [],
    subjectList: [],
    roomList: [],
    autoAssignBusy: false,
    onToggleCollapse: vi.fn(),
    onSelectTab: vi.fn(),
    onEnqueueOp: vi.fn(),
    onAutoAssign: vi.fn(),
  };

  it('renders General tab with editable scope, singular pluralization, and setup checklist', () => {
    const html = renderToStaticMarkup(<RightInspector {...commonProps} activeTab="General" />);
    expect(html).toContain('ACADEMIC SCOPE');
    expect(html).toContain('4th Semester');
    expect(html).toContain('1 section');
    expect(html).toContain('SETUP PROGRESS');
  });

  it('renders Constraints tab with plain labels, descriptions, and steppers', () => {
    const html = renderToStaticMarkup(<RightInspector {...commonProps} activeTab="Constraints" />);
    expect(html).toContain('Teaching periods per faculty per day');
    expect(html).toContain('Back-to-back periods allowed');
    expect(html).toContain('Minimum break between sessions');
    expect(html).toContain('Periods per section per day');
    expect(html).toContain('Inherited');
  });

  it('renders Checks tab with grouped Blocking, Warnings, Fix, Re-check, and Open full validation', () => {
    const semProps = {
      ...commonProps,
      selectedNode: {
        ...commonProps.selectedNode,
        id: 'sem_1',
        level: 'semester' as const,
        label: 'Sem 4',
      },
    };
    const html = renderToStaticMarkup(<RightInspector {...semProps} activeTab="Checks" />);
    expect(html).toContain('BLOCKING (1)');
    expect(html).toContain('WARNINGS (1)');
    expect(html).toContain('Re-check');
    expect(html).toContain('Fix');
    expect(html).toContain('Open full validation');

    const readyHtml = renderToStaticMarkup(
      <RightInspector
        {...commonProps}
        activeTab="Checks"
        state={{
          ...baseState,
          subjects: [{ ...baseState.subjects[0]!, assignedFacultyId: 'fac_1' }],
        }}
      />,
    );
    expect(readyHtml).toContain('Ready to generate');
  });
});
