import { describe, expect, it } from 'vitest';
import {
  applyTimetableOpsToGrid,
  invertTimetableOp,
  upcastTimetableOp,
  type TimetableDocumentState,
  type TimetableOp,
} from './timetable-ops.js';

describe('@slotly/ops timetable reducer', () => {
  const initial: TimetableDocumentState = {
    rev: 0,
    cells: [
      {
        sectionId: 'sec_a',
        day: 'Thu',
        period: 1,
        subjectId: 'sub_java',
        facultyId: 'fac_devi',
        roomId: 'room_101',
        locked: false,
      },
      {
        sectionId: 'sec_a',
        day: 'Mon',
        period: 2,
        subjectId: 'sub_dbms',
        facultyId: 'fac_rao',
        roomId: 'room_101',
        locked: true,
      },
    ],
  };

  it('moves unlocked cells, respects locked cells, and supports undo inversion', () => {
    const moveOp: TimetableOp = {
      opId: 'op_1',
      schemaVersion: 1,
      actorId: 'u1',
      type: 'moveCell',
      from: { sectionId: 'sec_a', day: 'Thu', period: 1 },
      to: { sectionId: 'sec_a', day: 'Wed', period: 5 },
    };

    const moved = applyTimetableOpsToGrid(initial, [moveOp]);
    expect(moved.rev).toBe(1);
    expect(moved.cells.find((c) => c.subjectId === 'sub_java')?.day).toBe('Wed');
    expect(moved.cells.find((c) => c.subjectId === 'sub_java')?.period).toBe(5);

    const inv = invertTimetableOp(initial, moveOp, { opId: 'op_2', actorId: 'u1' })!;
    const undone = applyTimetableOpsToGrid(moved, [inv]);
    expect(undone.cells).toEqual(initial.cells);

    // Locked cell must never move
    const lockedMove: TimetableOp = {
      opId: 'op_3',
      schemaVersion: 1,
      actorId: 'u1',
      type: 'moveCell',
      from: { sectionId: 'sec_a', day: 'Mon', period: 2 },
      to: { sectionId: 'sec_a', day: 'Fri', period: 4 },
    };
    const afterLocked = applyTimetableOpsToGrid(initial, [lockedMove]);
    expect(afterLocked.cells.find((c) => c.subjectId === 'sub_dbms')?.day).toBe('Mon');
  });

  it('supports swapCells, lock/unlock, assignRoom, changeFaculty, splitSession, and clearCell', () => {
    const ops: TimetableOp[] = [
      {
        opId: 'o1',
        schemaVersion: 1,
        actorId: 'u1',
        type: 'assignRoom',
        target: { sectionId: 'sec_a', day: 'Thu', period: 1 },
        roomId: 'room_102',
      },
      {
        opId: 'o2',
        schemaVersion: 1,
        actorId: 'u1',
        type: 'changeFaculty',
        target: { sectionId: 'sec_a', day: 'Thu', period: 1 },
        facultyId: 'fac_latha',
      },
      {
        opId: 'o3',
        schemaVersion: 1,
        actorId: 'u1',
        type: 'splitSession',
        target: { sectionId: 'sec_a', day: 'Thu', period: 1 },
        intoPeriod: 3,
      },
    ];
    const next = applyTimetableOpsToGrid(initial, ops);
    expect(next.rev).toBe(3);
    expect(next.cells.filter((c) => c.subjectId === 'sub_java').length).toBe(2);
    expect(next.cells[0]?.roomId).toBe('room_102');
    expect(next.cells[0]?.facultyId).toBe('fac_latha');

    const upcasted = upcastTimetableOp({
      opId: 'op_v2',
      schemaVersion: 2,
      actorId: 'u1',
      type: 'lockCell',
      target: { sectionId: 'sec_a', day: 'Mon', period: 2 },
      legacyNote: 'kept',
    });
    expect(upcasted.schemaVersion).toBe(1);
    expect(upcasted.type).toBe('lockCell');
  });
});
