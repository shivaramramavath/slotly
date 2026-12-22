import { describe, expect, it } from 'vitest';
import {
  applyBlueprintOps,
  applyOps,
  applyTimetableOps,
  createEmptyBlueprintState,
  CURRENT_OP_SCHEMA_VERSION,
  getEffectiveNodeRooms,
  migrateLegacyRoomAssignments,
  type BlueprintDocumentState,
  type BlueprintOp,
} from './index.js';

describe('@slotly/ops', () => {
  it('supports legacy smoke reducers', () => {
    const bp = applyOps(
      { rev: 0, entities: {} },
      [{ opId: 'op_1', schemaVersion: CURRENT_OP_SCHEMA_VERSION, type: 'NOOP', payload: {} }],
    );
    expect(bp.rev).toBe(1);

    const tt = applyTimetableOps(
      { rev: 2, assignments: {} },
      [{ opId: 'op_2', schemaVersion: CURRENT_OP_SCHEMA_VERSION, type: 'NOOP', payload: {} }],
    );
    expect(tt.rev).toBe(3);
  });

  it('property: apply then inverseOps restores the original blueprint content', () => {
    const base = createEmptyBlueprintState();
    const ops: BlueprintOp[] = [
      {
        opId: '1',
        schemaVersion: 1,
        actorId: 'u1',
        type: 'addSection',
        sectionId: 'sec_a',
        name: 'CSE-A',
        strength: 62,
      },
      {
        opId: '2',
        schemaVersion: 1,
        actorId: 'u1',
        type: 'setStrength',
        sectionId: 'sec_a',
        strength: 64,
      },
      {
        opId: '3',
        schemaVersion: 1,
        actorId: 'u1',
        type: 'addSubject',
        subjectId: 'sub_dbms',
        code: 'CS-301',
        name: 'DBMS',
        periodsPerWeek: 4,
        consecutivePeriods: 1,
        requiredRoomType: 'classroom',
        requiredEquipment: [],
        isRequired: true,
      },
      {
        opId: '4',
        schemaVersion: 1,
        actorId: 'u1',
        type: 'assignFaculty',
        subjectId: 'sub_dbms',
        facultyId: 'fac_rao',
        source: 'manual',
      },
    ];

    const forward = applyBlueprintOps(base, ops);
    expect(forward.state.rev).toBe(4);
    expect(forward.state.sections[0]?.strength).toBe(64);
    expect(forward.state.subjects[0]?.assignedFacultyId).toBe('fac_rao');

    const reverted = applyBlueprintOps(forward.state, forward.inverseOps);
    expect(reverted.state.sections).toEqual(base.sections);
    expect(reverted.state.subjects).toEqual(base.subjects);
  });

  it('property: applying a batch equals applying ops one by one', () => {
    const base = createEmptyBlueprintState();
    const ops: BlueprintOp[] = [
      {
        opId: 'a',
        schemaVersion: 1,
        actorId: 'u1',
        type: 'addSection',
        sectionId: 'sec_1',
        name: 'CSE-A',
        strength: 60,
      },
      {
        opId: 'b',
        schemaVersion: 1,
        actorId: 'u1',
        type: 'renameSection',
        sectionId: 'sec_1',
        name: 'CSE-Alpha',
      },
      {
        opId: 'c',
        schemaVersion: 1,
        actorId: 'u1',
        type: 'setFixedRoom',
        sectionId: 'sec_1',
        roomId: 'room_101',
      },
    ];

    const batch = applyBlueprintOps(base, ops);
    let seq = base;
    for (const op of ops) {
      seq = applyBlueprintOps(seq, [op]).state;
    }

    expect(batch.state).toEqual(seq);
  });

  it('manages centralized Section & Batch room pools with inheritance and legacy migration', () => {
    const base = createEmptyBlueprintState();
    base.sections = [{ sectionId: 'sec_1', name: 'CSE-A', strength: 60, fixedRoomId: null, batches: [] }];
    base.hierarchyNodes = [
      { id: 'sec_1', level: 'section', label: 'CSE-A', parentId: 'inst', strength: 60 },
      { id: 'batch_1', level: 'batch', label: 'Batch 1', parentId: 'sec_1', strength: 30 },
    ];

    const res1 = applyBlueprintOps(base, [
      {
        opId: 'r1',
        schemaVersion: 1,
        actorId: 'u1',
        type: 'assignNodeRoom',
        nodeId: 'sec_1',
        nodeLevel: 'section',
        roomId: 'room_201',
      },
      {
        opId: 'r2',
        schemaVersion: 1,
        actorId: 'u1',
        type: 'assignNodeRoom',
        nodeId: 'batch_1',
        nodeLevel: 'batch',
        roomId: 'room_301',
      },
    ]);

    const secPool = getEffectiveNodeRooms(res1.state, 'sec_1');
    const batchPool = getEffectiveNodeRooms(res1.state, 'batch_1');
    expect(secPool.ownRoomIds).toEqual(['room_201']);
    expect(batchPool.ownRoomIds).toEqual(['room_301']);
    expect(batchPool.inheritedRoomIds).toEqual(['room_201']);
    expect(batchPool.effectiveRoomIds).toEqual(['room_301', 'room_201']);

    const undone = applyBlueprintOps(res1.state, res1.inverseOps);
    expect(getEffectiveNodeRooms(undone.state, 'batch_1').effectiveRoomIds).toEqual([]);

    const legacy = structuredClone(base);
    legacy.subjects = [
      {
        subjectId: 's1',
        code: 'CS101',
        name: 'OS',
        periodsPerWeek: 3,
        consecutivePeriods: 1,
        requiredRoomType: 'classroom',
        requiredEquipment: [],
        isRequired: true,
        assignedFacultyId: null,
        electiveGroup: null,
        assignedRoomId: 'room_legacy',
      } as BlueprintDocumentState['subjects'][number],
    ];
    const migrated = migrateLegacyRoomAssignments(legacy);
    expect(migrated.migrated).toBe(true);
    expect(getEffectiveNodeRooms(migrated.state, 'sec_1').ownRoomIds).toContain('room_legacy');
  });
});
