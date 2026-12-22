import { describe, expect, it } from 'vitest';
import {
  computePropagationImpact,
  createEmptyBlueprintState,
  hasNodeResourceOverrides,
  resolveNodeResources,
} from './index.js';

describe('Hierarchical resource inheritance and propagation', () => {
  it('resolves INHERITED, OVERRIDDEN, DISABLED, and LOCAL states from Department down to Batch', () => {
    const state = createEmptyBlueprintState();
    state.hierarchyNodes = [
      { id: 'dept_cse', level: 'department', label: 'CSE Dept', parentId: 'inst' },
      { id: 'prog_btech', level: 'program', label: 'B.Tech', parentId: 'dept_cse' },
      { id: 'sem_1', level: 'semester', label: 'Sem 1', parentId: 'prog_btech' },
      { id: 'sec_1', level: 'section', label: 'CSE-A', parentId: 'sem_1', strength: 60 },
      { id: 'batch_1', level: 'batch', label: 'Batch 1', parentId: 'sec_1', strength: 30 },
    ];
    state.overrides = {
      'nodeResources:dept_cse': {
        facultyIds: ['fac_1', 'fac_2'],
        subjectIds: ['sub_1', 'sub_2'],
        roomIds: ['room_101', 'room_202'],
      },
      'nodeResources:sec_1': {
        disabledSubjectIds: ['sub_2'],
        localOverrides: { fac_1: { maxPeriods: 16 } },
      },
      'nodeResources:batch_1': {
        roomIds: ['room_301'],
      },
    };

    const progRes = resolveNodeResources(state, 'prog_btech');
    expect(progRes.faculty.map((f) => f.status)).toEqual(['INHERITED', 'INHERITED']);
    expect(progRes.rooms.map((r) => r.status)).toEqual(['INHERITED', 'INHERITED']);
    expect(hasNodeResourceOverrides(state, 'prog_btech')).toBe(false);

    const secRes = resolveNodeResources(state, 'sec_1');
    expect(secRes.faculty.find((f) => f.id === 'fac_1')?.status).toBe('OVERRIDDEN');
    expect(secRes.subjects.find((s) => s.id === 'sub_2')?.status).toBe('DISABLED');
    expect(hasNodeResourceOverrides(state, 'sec_1')).toBe(true);

    const batchRes = resolveNodeResources(state, 'batch_1');
    expect(batchRes.rooms.find((r) => r.id === 'room_301')?.status).toBe('LOCAL');
    expect(batchRes.rooms.find((r) => r.id === 'room_101')?.status).toBe('INHERITED');
  });

  it('computes propagation impact and warns on allocated rooms in descendants', () => {
    const state = createEmptyBlueprintState();
    state.hierarchyNodes = [
      { id: 'dept_cse', level: 'department', label: 'CSE Dept', parentId: 'inst' },
      { id: 'sec_1', level: 'section', label: 'CSE-A', parentId: 'dept_cse', strength: 60 },
      { id: 'sec_2', level: 'section', label: 'CSE-B', parentId: 'dept_cse', strength: 60 },
    ];
    state.overrides = {
      'nodeResources:dept_cse': { roomIds: ['room_202'] },
      'nodeResources:sec_1': { roomIds: ['room_202'] },
    };

    const impact = computePropagationImpact(state, 'dept_cse', 'rooms', 'room_202', 'remove');
    expect(impact.affectedLabels).toEqual(['CSE-A', 'CSE-B']);
    expect(impact.conflictNodeLabels).toEqual(['CSE-A']);
  });

  it('guards against circular hierarchy references', () => {
    const state = createEmptyBlueprintState();
    state.hierarchyNodes = [
      { id: 'n1', level: 'department', label: 'N1', parentId: 'n2' },
      { id: 'n2', level: 'program', label: 'N2', parentId: 'n1' },
    ];
    const res = resolveNodeResources(state, 'n1');
    expect(res.hasCircularRef).toBe(true);
  });

  it('ensures Institution node never owns or inherits resources', () => {
    const state = createEmptyBlueprintState();
    state.hierarchyNodes = [
      { id: 'dept_cse', level: 'department', label: 'CSE Dept', parentId: 'inst' },
    ];
    state.overrides = {
      'nodeResources:inst': { facultyIds: ['fac_1'], roomIds: ['room_1'] },
      'nodeResources:dept_cse': { facultyIds: ['fac_2'], roomIds: ['room_2'] },
    };
    const instRes = resolveNodeResources(state, 'inst');
    expect(instRes.faculty).toEqual([]);
    expect(instRes.subjects).toEqual([]);
    expect(instRes.rooms).toEqual([]);
    expect(hasNodeResourceOverrides(state, 'inst')).toBe(false);

    const deptRes = resolveNodeResources(state, 'dept_cse');
    expect(deptRes.faculty.map((f) => f.id)).toEqual(['fac_2']);
    expect(deptRes.rooms.map((r) => r.id)).toEqual(['room_2']);
  });
});
