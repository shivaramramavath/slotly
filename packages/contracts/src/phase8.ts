import { z } from 'zod';

export const NotificationTypeSchema = z.enum([
  'generation.completed',
  'generation.failed',
  'timetable.published',
  'role.changed',
  'conflict.detected',
  'workload.alert',
  'availability.requested',
  'availability.decided',
  'weekly.digest',
]);
export type NotificationType = z.infer<typeof NotificationTypeSchema>;

export const NotificationFilterSchema = z.enum([
  'all',
  'publishing',
  'generation',
  'workload',
  'unread',
]);
export type NotificationFilter = z.infer<typeof NotificationFilterSchema>;

export const CreateAvailabilityRequestSchema = z.object({
  unavailableCells: z
    .array(
      z.object({
        day: z.string().min(1),
        period: z.number().int().min(1),
      }),
    )
    .min(1),
  reason: z.string().trim().min(3).max(400),
});
export type CreateAvailabilityRequestInput = z.infer<typeof CreateAvailabilityRequestSchema>;

export const DecideAvailabilityRequestSchema = z.object({
  decision: z.enum(['ACCEPT', 'DECLINE']),
  reason: z.string().trim().max(400).optional(),
});
export type DecideAvailabilityRequestInput = z.infer<typeof DecideAvailabilityRequestSchema>;

export const PlatformInstitutionStatusActionSchema = z.object({
  action: z.enum(['SUSPEND', 'REACTIVATE', 'DEACTIVATE']),
  reason: z.string().trim().min(3).max(400),
});
export type PlatformInstitutionStatusActionInput = z.infer<
  typeof PlatformInstitutionStatusActionSchema
>;

export const CreateSupportCaseSchema = z.object({
  institutionId: z.string().min(1),
  subject: z.string().trim().min(3).max(160),
  description: z.string().trim().min(5).max(1000),
});
export type CreateSupportCaseInput = z.infer<typeof CreateSupportCaseSchema>;

export const GrantSupportAccessSchema = z.object({
  durationHours: z.number().int().min(1).max(24).default(4),
  reason: z.string().trim().min(3).max(400),
});
export type GrantSupportAccessInput = z.infer<typeof GrantSupportAccessSchema>;

export const ReviewTemplateSchema = z.object({
  decision: z.enum(['approved', 'rejected']),
  reason: z.string().trim().max(400).optional(),
});
export type ReviewTemplateInput = z.infer<typeof ReviewTemplateSchema>;
