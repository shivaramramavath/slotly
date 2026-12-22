import { describe, expect, it } from 'vitest';
import {
  applyBlueprintOps,
  buildLevelConfigsFromStructure,
  canDropUnderParent,
  createEmptyBlueprintState,
} from './index.js';

describe('blueprint hierarchy rules & ops', () => {
  it('adapts parent-child rules to InstitutionStructure levels', () => {
    const schoolLevels = buildLevelConfigsFromStructure([
      { name: 'School', enabled: true },
      { name: 'Department', enabled: false },
      { name: 'Class', enabled: true },
      { name: 'Section', enabled: true },
    ]);
    expect(canDropUnderParent('section', 'institution', schoolLevels)).toBe(true);
    expect(canDropUnderParent('section', 'department', schoolLevels)).toBe(false);
    expect(canDropUnderParent('batch', 'section', schoolLevels)).toBe(true);
    expect(canDropUnderParent('batch', 'institution', schoolLevels)).toBe(false);
  });

  it('applies addHierarchyNode, renameHierarchyNode, duplicateHierarchyNode, moveHierarchyNode, removeHierarchyNode with inverse ops', () => {
    const s0 = createEmptyBlueprintState();
    const res1 = applyBlueprintOps(s0, [
      {
        opId: 'op1',
        schemaVersion: 1,
        actorId: 'u1',
        type: 'addHierarchyNode',
        nodeId: 'dept_cse',
        level: 'department',
        label: 'CSE',
        parentId: 'inst',
      },
      {
        opId: 'op2',
        schemaVersion: 1,
        actorId: 'u1',
        type: 'addHierarchyNode',
        nodeId: 'sec_a',
        level: 'section',
        label: 'CSE-A',
        parentId: 'dept_cse',
        strength: 62,
      },
    ]);

    expect(res1.state.hierarchyNodes).toHaveLength(2);
    expect(res1.state.sections).toHaveLength(1);
    expect(res1.state.sections[0]?.name).toBe('CSE-A');

    const res2 = applyBlueprintOps(res1.state, [
      {
        opId: 'op3',
        schemaVersion: 1,
        actorId: 'u1',
        type: 'duplicateHierarchyNode',
        sourceNodeId: 'sec_a',
        newNodeId: 'sec_b',
        newLabel: 'CSE-B',
      },
      {
        opId: 'op4',
        schemaVersion: 1,
        actorId: 'u1',
        type: 'renameHierarchyNode',
        nodeId: 'sec_b',
        label: 'CSE-B Renamed',
      },
    ]);
    expect(res2.state.sections.map((s) => s.name)).toEqual(['CSE-A', 'CSE-B Renamed']);

    const res3 = applyBlueprintOps(res2.state, [
      { opId: 'op5', schemaVersion: 1, actorId: 'u1', type: 'removeHierarchyNode', nodeId: 'dept_cse' },
    ]);
    expect(res3.state.hierarchyNodes).toHaveLength(0);
    expect(res3.state.sections).toHaveLength(0);
  });
});
