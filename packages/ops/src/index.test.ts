import { describe, expect, it } from 'vitest';
import {
  applyBlueprintOps,
  applyOps,
  applyTimetableOps,
  createEmptyBlueprintState,
  CURRENT_OP_SCHEMA_VERSION,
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
});
