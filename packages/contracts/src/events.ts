import { z } from 'zod';

const baseEventEnvelope = z.object({
  eventId: z.string(),
  institutionId: z.string(),
  timestamp: z.string().datetime(),
  actorId: z.string().optional(),
});

export const BpEventSchema = baseEventEnvelope.extend({
  channel: z.literal('blueprint'),
  projectId: z.string(),
  draftId: z.string(),
  rev: z.number().int().nonnegative(),
  type: z.enum([
    'BP_OPS_APPLIED',
    'BP_VALIDATION_UPDATED',
    'BP_CURSOR_MOVED',
    'BP_PRESENCE_CHANGED',
  ]),
  payload: z.record(z.unknown()),
});
export type BpEvent = z.infer<typeof BpEventSchema>;

export const EditorEventSchema = baseEventEnvelope.extend({
  channel: z.literal('editor'),
  projectId: z.string(),
  versionId: z.string(),
  rev: z.number().int().nonnegative(),
  type: z.enum([
    'TT_OPS_APPLIED',
    'TT_VALIDATION_UPDATED',
    'TT_VERSION_SAVED',
    'TT_PUBLISHED',
    'TT_PRESENCE_CHANGED',
  ]),
  payload: z.record(z.unknown()),
});
export type EditorEvent = z.infer<typeof EditorEventSchema>;

export const GenEventSchema = baseEventEnvelope.extend({
  channel: z.literal('generation'),
  projectId: z.string(),
  jobId: z.string(),
  type: z.enum([
    'GEN_STARTED',
    'GEN_PROGRESS',
    'GEN_ALTERNATIVE_READY',
    'GEN_COMPLETED',
    'GEN_FAILED',
    'GEN_CANCELLED',
  ]),
  payload: z.record(z.unknown()),
});
export type GenEvent = z.infer<typeof GenEventSchema>;

export const UserEventSchema = baseEventEnvelope.extend({
  channel: z.literal('user'),
  userId: z.string(),
  type: z.enum([
    'NOTIFICATION_CREATED',
    'MEMBERSHIP_CHANGED',
    'AVAILABILITY_REQUEST_UPDATED',
  ]),
  payload: z.record(z.unknown()),
});
export type UserEvent = z.infer<typeof UserEventSchema>;

export const SocketEventSchema = z.discriminatedUnion('channel', [
  BpEventSchema,
  EditorEventSchema,
  GenEventSchema,
  UserEventSchema,
]);
export type SocketEvent = z.infer<typeof SocketEventSchema>;
