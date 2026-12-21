import { z } from 'zod';
import { CURRENT_OP_SCHEMA_VERSION, OpMetaSchema } from './types.js';

export interface TimetableGridCell {
  sectionId: string;
  day: string;
  period: number;
  subjectId: string;
  facultyId: string;
  roomId: string;
  locked: boolean;
}

export interface TimetableDocumentState {
  rev: number;
  cells: TimetableGridCell[];
}

export const CellCoordSchema = z.object({
  sectionId: z.string().min(1),
  day: z.string().min(1),
  period: z.number().int().min(1),
});
export type CellCoord = z.infer<typeof CellCoordSchema>;

export const TimetableOpSchema = z.discriminatedUnion('type', [
  OpMetaSchema.extend({
    type: z.literal('moveCell'),
    from: CellCoordSchema,
    to: CellCoordSchema,
  }),
  OpMetaSchema.extend({
    type: z.literal('swapCells'),
    a: CellCoordSchema,
    b: CellCoordSchema,
  }),
  OpMetaSchema.extend({
    type: z.literal('splitSession'),
    target: CellCoordSchema,
    intoPeriod: z.number().int().min(1),
  }),
  OpMetaSchema.extend({
    type: z.literal('clearCell'),
    target: CellCoordSchema,
  }),
  OpMetaSchema.extend({
    type: z.literal('lockCell'),
    target: CellCoordSchema,
  }),
  OpMetaSchema.extend({
    type: z.literal('unlockCell'),
    target: CellCoordSchema,
  }),
  OpMetaSchema.extend({
    type: z.literal('assignRoom'),
    target: CellCoordSchema,
    roomId: z.string().min(1),
  }),
  OpMetaSchema.extend({
    type: z.literal('changeFaculty'),
    target: CellCoordSchema,
    facultyId: z.string().min(1),
  }),
]);

export type TimetableOp = z.infer<typeof TimetableOpSchema>;

function sameCoord(c: TimetableGridCell, coord: CellCoord): boolean {
  return c.sectionId === coord.sectionId && c.day === coord.day && c.period === coord.period;
}

export function upcastTimetableOp(raw: Record<string, unknown>): TimetableOp {
  const ver = typeof raw.schemaVersion === 'number' ? raw.schemaVersion : CURRENT_OP_SCHEMA_VERSION;
  // v1 -> v2 upcast: normalize optional legacy reason/metadata fields
  const normalized: Record<string, unknown> = {
    ...raw,
    schemaVersion: ver >= 2 ? CURRENT_OP_SCHEMA_VERSION : ver,
  };
  return TimetableOpSchema.parse(normalized);
}

export function applyTimetableOpsToGrid(
  state: TimetableDocumentState,
  ops: readonly TimetableOp[],
): TimetableDocumentState {
  let cells = state.cells.map((c) => ({ ...c }));
  let rev = state.rev;

  for (const op of ops) {
    switch (op.type) {
      case 'moveCell': {
        const srcIdx = cells.findIndex((c) => sameCoord(c, op.from));
        if (srcIdx !== -1 && !cells[srcIdx]!.locked) {
          const occupied = cells.some((c) => sameCoord(c, op.to));
          if (!occupied) {
            cells[srcIdx] = {
              ...cells[srcIdx]!,
              sectionId: op.to.sectionId,
              day: op.to.day,
              period: op.to.period,
            };
          }
        }
        break;
      }
      case 'swapCells': {
        const idxA = cells.findIndex((c) => sameCoord(c, op.a));
        const idxB = cells.findIndex((c) => sameCoord(c, op.b));
        if (idxA !== -1 && idxB !== -1 && !cells[idxA]!.locked && !cells[idxB]!.locked) {
          const cellA = cells[idxA]!;
          const cellB = cells[idxB]!;
          cells[idxA] = {
            ...cellA,
            sectionId: op.b.sectionId,
            day: op.b.day,
            period: op.b.period,
          };
          cells[idxB] = {
            ...cellB,
            sectionId: op.a.sectionId,
            day: op.a.day,
            period: op.a.period,
          };
        }
        break;
      }
      case 'splitSession': {
        const src = cells.find((c) => sameCoord(c, op.target));
        if (src && !src.locked) {
          const exists = cells.some(
            (c) =>
              c.sectionId === src.sectionId && c.day === src.day && c.period === op.intoPeriod,
          );
          if (!exists) {
            cells.push({
              ...src,
              period: op.intoPeriod,
            });
          }
        }
        break;
      }
      case 'clearCell': {
        const target = cells.find((c) => sameCoord(c, op.target));
        if (target && !target.locked) {
          cells = cells.filter((c) => !sameCoord(c, op.target));
        }
        break;
      }
      case 'lockCell': {
        cells = cells.map((c) => (sameCoord(c, op.target) ? { ...c, locked: true } : c));
        break;
      }
      case 'unlockCell': {
        cells = cells.map((c) => (sameCoord(c, op.target) ? { ...c, locked: false } : c));
        break;
      }
      case 'assignRoom': {
        cells = cells.map((c) =>
          sameCoord(c, op.target) && !c.locked ? { ...c, roomId: op.roomId } : c,
        );
        break;
      }
      case 'changeFaculty': {
        cells = cells.map((c) =>
          sameCoord(c, op.target) && !c.locked ? { ...c, facultyId: op.facultyId } : c,
        );
        break;
      }
    }
    rev += 1;
  }

  return { rev, cells };
}

export function invertTimetableOp(
  stateBefore: TimetableDocumentState,
  op: TimetableOp,
  meta: { opId: string; actorId: string },
): TimetableOp | null {
  switch (op.type) {
    case 'moveCell':
      return { ...meta, schemaVersion: CURRENT_OP_SCHEMA_VERSION, type: 'moveCell', from: op.to, to: op.from };
    case 'swapCells':
      return { ...meta, schemaVersion: CURRENT_OP_SCHEMA_VERSION, type: 'swapCells', a: op.b, b: op.a };
    case 'lockCell':
      return { ...meta, schemaVersion: CURRENT_OP_SCHEMA_VERSION, type: 'unlockCell', target: op.target };
    case 'unlockCell':
      return { ...meta, schemaVersion: CURRENT_OP_SCHEMA_VERSION, type: 'lockCell', target: op.target };
    case 'assignRoom': {
      const prev = stateBefore.cells.find((c) => sameCoord(c, op.target));
      if (!prev) return null;
      return { ...meta, schemaVersion: CURRENT_OP_SCHEMA_VERSION, type: 'assignRoom', target: op.target, roomId: prev.roomId };
    }
    case 'changeFaculty': {
      const prev = stateBefore.cells.find((c) => sameCoord(c, op.target));
      if (!prev) return null;
      return { ...meta, schemaVersion: CURRENT_OP_SCHEMA_VERSION, type: 'changeFaculty', target: op.target, facultyId: prev.facultyId };
    }
    case 'splitSession':
      return {
        ...meta,
        schemaVersion: CURRENT_OP_SCHEMA_VERSION,
        type: 'clearCell',
        target: { sectionId: op.target.sectionId, day: op.target.day, period: op.intoPeriod },
      };
    case 'clearCell':
      return null;
  }
}
