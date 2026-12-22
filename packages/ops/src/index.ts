import { z } from 'zod';

export * from './types.js';
export * from './hierarchy.js';
export * from './inheritance.js';
export * from './reducer.js';
export * from './timetable-ops.js';

export const BaseOpSchema = z.object({
  opId: z.string(),
  schemaVersion: z.number().int().positive().default(1),
  type: z.string(),
  payload: z.record(z.unknown()),
});
export type BaseOp = z.infer<typeof BaseOpSchema>;

export interface BlueprintState {
  rev: number;
  entities: Record<string, unknown>;
}

export interface TimetableState {
  rev: number;
  assignments: Record<string, unknown>;
}

export function upcastOp(op: BaseOp): BaseOp {
  return {
    ...op,
    schemaVersion: 1,
  };
}

export function applyOps(state: BlueprintState, ops: readonly BaseOp[]): BlueprintState {
  let next = state;
  for (const rawOp of ops) {
    const op = upcastOp(rawOp);
    next = {
      ...next,
      rev: next.rev + 1,
      entities: {
        ...next.entities,
        [`lastOp:${op.opId}`]: op.type,
      },
    };
  }
  return next;
}

export function applyTimetableOps(
  state: TimetableState,
  ops: readonly BaseOp[],
): TimetableState {
  let next = state;
  for (const rawOp of ops) {
    const op = upcastOp(rawOp);
    next = {
      ...next,
      rev: next.rev + 1,
      assignments: {
        ...next.assignments,
        [`lastOp:${op.opId}`]: op.type,
      },
    };
  }
  return next;
}
