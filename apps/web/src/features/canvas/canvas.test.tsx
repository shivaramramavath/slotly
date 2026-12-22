import * as React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { DEFAULT_LEVEL_CONFIGS, type BlueprintDocumentState } from '@slotly/ops';
import { Combobox } from '@/shared/ui/combobox';
import type { CanvasGraphNode, CanvasPaletteItem } from './api/canvas.api';
import { AiAssistantDrawer } from './components/AiAssistantDrawer';
import { BottomToolbar } from './components/BottomToolbar';
import { ReadinessCard } from './components/CanvasOverlays';
import { LevelRail } from './components/LevelRail';
import { RightInspector } from './components/RightInspector';
import {
  computeNewChildPosition,
  formatRoomType,
  getLevelDisabledReason,
  resolveDropParent,
} from './model/drop-rules';

const sampleNodes: CanvasGraphNode[] = [
  {
    id: 'inst',
    level: 'institution',
    parentId: null,
    label: 'Aditya Institute',
    summary: '1 semester',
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
    label: 'Semester 3',
    summary: '0 sections',
    status: 'attention',
    progress: 20,
    blockingCount: 1,
    warningCount: 0,
    childCount: 0,
    optional: true,
  },
];

describe('canvas drop rules and formatting', () => {
  it('formats raw room types into human-readable labels', () => {
    expect(formatRoomType('computer_lab')).toBe('Computer lab');
    expect(formatRoomType('science_lab')).toBe('Science lab');
    expect(formatRoomType('classroom')).toBe('Classroom');
    expect(formatRoomType(null)).toBe('Any room');
  });

  it('resolves valid parent under pointer and rejects invalid parent drops', () => {
    const positions = {
      inst: { x: 100, y: 20 },
      sem_1: { x: 100, y: 200 },
    };
    const valid = resolveDropParent(
      { x: 140, y: 230 },
      sampleNodes,
      positions,
      'section',
      DEFAULT_LEVEL_CONFIGS,
      null,
    );
    expect(valid.parent?.id).toBe('sem_1');
    expect(valid.reason).toBeNull();

    const invalid = resolveDropParent(
      { x: 140, y: 50 },
      sampleNodes,
      positions,
      'batch',
      DEFAULT_LEVEL_CONFIGS,
      null,
    );
    expect(invalid.parent).toBeNull();
    expect(invalid.reason).toContain('Cannot place batch inside institution');
  });

  it('computes disabled reason when no valid parent exists or max count reached', () => {
    const batchCfg = DEFAULT_LEVEL_CONFIGS.find((c) => c.key === 'batch')!;
    const instCfg = DEFAULT_LEVEL_CONFIGS.find((c) => c.key === 'institution')!;

    expect(getLevelDisabledReason(batchCfg, 0, sampleNodes, DEFAULT_LEVEL_CONFIGS)).toContain(
      'Add Section first',
    );
    expect(getLevelDisabledReason(instCfg, 1, sampleNodes, DEFAULT_LEVEL_CONFIGS)).toBe(
      'Maximum 1 allowed',
    );
  });

  it('places new child near parent without shifting siblings', () => {
    const pos = computeNewChildPosition({ x: 200, y: 100 }, [{ x: 200, y: 256 }]);
    expect(pos).toEqual({ x: 480, y: 256 });
  });
});

describe('canvas UI components', () => {
  it('renders LevelRail with collapse control, optional footer, and disabled helper', () => {
    const levels: CanvasPaletteItem[] = DEFAULT_LEVEL_CONFIGS.map((c) => ({
      ...c,
      count: c.key === 'institution' ? 1 : c.key === 'semester' ? 1 : 0,
    }));

    const html = renderToStaticMarkup(
      <LevelRail levels={levels} nodes={sampleNodes} onQuickAdd={vi.fn()} />,
    );

    expect(html).toContain('HIERARCHY LEVELS');
    expect(html).toContain('Dashed = optional');
    expect(html).toContain('Add Section first');
    expect(html).toContain('border-dashed');
  });

  it('renders Combobox without native select elements', () => {
    const html = renderToStaticMarkup(
      <Combobox
        value=""
        onChange={vi.fn()}
        placeholder="Pick faculty"
        options={[{ value: 'f1', label: 'Dr. Anand Rao', subtitle: 'CSE' }]}
      />,
    );

    expect(html).toContain('role="combobox"');
    expect(html).not.toContain('<select');
  });

  it('renders RightInspector with searchable comboboxes, readable room types, and no native selects', () => {
    const state: BlueprintDocumentState = {
      rev: 1,
      curriculumSource: 'new',
      missingRequiredSubjects: [],
      overrides: {},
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
          name: 'Operating Systems Lab',
          periodsPerWeek: 2,
          consecutivePeriods: 2,
          requiredRoomType: 'computer_lab',
          requiredEquipment: [],
          isRequired: true,
          electiveGroup: null,
          assignedFacultyId: null,
        },
      ],
      advanced: { maxConsecutiveSameSubject: 2 },
      hierarchyNodes: [],
    };

    const instHtml = renderToStaticMarkup(
      <RightInspector
        projectId="proj_1"
        collapsed={false}
        activeTab="Resources"
        selectedNode={sampleNodes[0]!}
        allNodes={sampleNodes}
        state={state}
        issueCount={0}
        facultyList={[]}
        subjectList={[]}
        roomList={[]}
        autoAssignBusy={false}
        onToggleCollapse={vi.fn()}
        onSelectTab={vi.fn()}
        onEnqueueOp={vi.fn()}
        onAutoAssign={vi.fn()}
      />,
    );
    // Institution node has NO Resources tab and falls back to General
    expect(instHtml).not.toContain('>Resources<');
    expect(instHtml).toContain('Departments');

    const html = renderToStaticMarkup(
      <RightInspector
        projectId="proj_1"
        collapsed={false}
        activeTab="Resources"
        selectedNode={{
          id: 'dept_cse',
          level: 'department',
          parentId: 'inst',
          label: 'CSE Department',
          summary: '',
          status: 'complete',
          progress: 100,
          blockingCount: 0,
          warningCount: 0,
          childCount: 1,
          optional: true,
        }}
        allNodes={sampleNodes}
        state={state}
        issueCount={0}
        facultyList={[
          {
            _id: 'fac_1',
            kind: 'faculty',
            name: 'Dr. Anand Rao',
            department: 'CSE',
            qualifiedSubjectIds: ['sub_1'],
            workload: { maxPeriods: 20 },
            v: 1,
          },
        ]}
        subjectList={[
          {
            _id: 'sub_1',
            kind: 'subject',
            code: 'CS301',
            name: 'Operating Systems Lab',
            department: 'CSE',
            periodsPerWeek: 2,
            requiredRoomType: 'computer_lab',
            v: 1,
          },
        ]}
        roomList={[
          {
            _id: 'room_1',
            kind: 'room',
            name: 'Lab 101',
            type: 'computer_lab',
            capacity: 60,
            v: 1,
          },
        ]}
        autoAssignBusy={false}
        onToggleCollapse={vi.fn()}
        onSelectTab={vi.fn()}
        onEnqueueOp={vi.fn()}
        onAutoAssign={vi.fn()}
      />,
    );

    expect(html).not.toContain('<select');
    expect(html).not.toContain('Slotly AI');
    expect(html).toContain('Subjects');
    expect(html).toContain('Faculty');
    expect(html).toContain('Rooms');
    expect(html).toContain('Assign by subject (optional');
    expect(html).toContain('role="combobox"');
    expect(html).not.toContain('text-yellow-400');

    // Semester node must NOT show Rooms tab
    const semHtml = renderToStaticMarkup(
      <RightInspector
        projectId="proj_1"
        collapsed={false}
        activeTab="Resources"
        selectedNode={{
          id: 'sem_1',
          level: 'semester',
          parentId: 'inst',
          label: 'Sem 3',
          summary: '1 section',
          status: 'attention',
          progress: 50,
          blockingCount: 0,
          warningCount: 1,
          childCount: 1,
          optional: false,
        }}
        allNodes={sampleNodes}
        state={state}
        issueCount={1}
        facultyList={[]}
        subjectList={[]}
        roomList={[]}
        autoAssignBusy={false}
        onToggleCollapse={vi.fn()}
        onSelectTab={vi.fn()}
        onEnqueueOp={vi.fn()}
        onAutoAssign={vi.fn()}
      />,
    );
    expect(semHtml).toContain('Rooms');

    // Section node DOES show Rooms tab
    const secHtml = renderToStaticMarkup(
      <RightInspector
        projectId="proj_1"
        collapsed={false}
        activeTab="Resources"
        selectedNode={{
          id: 'sec_1',
          level: 'section',
          parentId: 'sem_1',
          label: 'CSE-A',
          summary: '60 students',
          status: 'attention',
          progress: 50,
          blockingCount: 0,
          warningCount: 1,
          childCount: 0,
          optional: false,
          strength: 60,
        }}
        allNodes={sampleNodes}
        state={state}
        issueCount={1}
        facultyList={[]}
        subjectList={[]}
        roomList={[]}
        autoAssignBusy={false}
        onToggleCollapse={vi.fn()}
        onSelectTab={vi.fn()}
        onEnqueueOp={vi.fn()}
        onAutoAssign={vi.fn()}
      />,
    );
    expect(secHtml).toContain('Rooms');

    const aiHtml = renderToStaticMarkup(
      <AiAssistantDrawer
        open={true}
        aiAvailable={true}
        aiInput=""
        aiBusy={false}
        aiError={null}
        proposal={null}
        onClose={vi.fn()}
        onAiInputChange={vi.fn()}
        onAiPrompt={vi.fn()}
        onAiAccept={vi.fn()}
        onAiReject={vi.fn()}
      />,
    );
    expect(aiHtml).toContain('Slotly AI');
    expect(aiHtml).toContain('Schedule Assistant');
    expect(aiHtml).toContain('Enter to send');
  });

  it('renders ReadinessCard collapsible with clickable checks triggers and BottomToolbar with legend help', () => {
    const readinessHtml = renderToStaticMarkup(
      <ReadinessCard percent={75} blocking={2} warnings={1} onOpenChecks={vi.fn()} />,
    );
    expect(readinessHtml).toContain('Collapse readiness card');
    expect(readinessHtml).toContain('Open blocking checks');
    expect(readinessHtml).toContain('Open warning checks');
    expect(readinessHtml).toContain('75%');

    const toolbarHtml = renderToStaticMarkup(
      <BottomToolbar
        mode="select"
        lockRows={false}
        edgeMode="curved"
        zoomPercent={100}
        onModeChange={vi.fn()}
        onToggleLockRows={vi.fn()}
        onEdgeModeChange={vi.fn()}
        onUndo={vi.fn()}
        onRedo={vi.fn()}
        onSearchOpen={vi.fn()}
        onZoomOut={vi.fn()}
        onZoomIn={vi.fn()}
        onFitView={vi.fn()}
        onAutoLayout={vi.fn()}
        onFullscreen={vi.fn()}
      />,
    );
    expect(toolbarHtml).toContain('Legend &amp; shortcuts (?)');
    expect(toolbarHtml).toContain('Auto layout (L)');
    expect(toolbarHtml).not.toContain('Reset auto layout');

    const collapsedRailHtml = renderToStaticMarkup(
      <RightInspector
        projectId="proj_1"
        collapsed={true}
        activeTab="Checks"
        selectedNode={sampleNodes[0]!}
        allNodes={sampleNodes}
        state={{
          rev: 1,
          curriculumSource: 'new',
          missingRequiredSubjects: [],
          layoutPositions: {},
          scope: {
            academicYear: '2026-27',
            term: 'Odd',
            semester: '5th Semester',
            departmentIds: [],
            programIds: [],
            yearOfStudy: '2nd Year',
          },
          sections: [],
          subjects: [],
          advanced: { maxConsecutiveSameSubject: 2 },
          hierarchyNodes: [],
          overrides: {},
        }}
        issueCount={3}
        facultyList={[]}
        subjectList={[]}
        roomList={[]}
        autoAssignBusy={false}
        onToggleCollapse={vi.fn()}
        onSelectTab={vi.fn()}
        onEnqueueOp={vi.fn()}
        onAutoAssign={vi.fn()}
      />,
    );
    expect(collapsedRailHtml).toContain('aria-pressed="true"');
    expect(collapsedRailHtml).toContain('title="Checks"');
    expect(collapsedRailHtml).toContain('>3<');
  });
});
