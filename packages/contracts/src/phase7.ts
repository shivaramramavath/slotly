import { z } from 'zod';

export const SubmitTimetableOpsSchema = z.object({
  baseRev: z.number().int().nonnegative(),
  ops: z.array(z.record(z.unknown())).min(1),
});
export type SubmitTimetableOpsInput = z.infer<typeof SubmitTimetableOpsSchema>;

export const SaveVersionSchema = z.object({
  name: z.string().trim().min(2).max(120),
  note: z.string().trim().max(400).default(''),
  publishAfterSaving: z.boolean().default(false),
});
export type SaveVersionInput = z.infer<typeof SaveVersionSchema>;

export const TogglePublicLinkSchema = z.object({
  enabled: z.boolean(),
  scope: z.enum(['WHOLE_INSTITUTION', 'DEPARTMENT', 'SECTION']).default('WHOLE_INSTITUTION'),
});
export type TogglePublicLinkInput = z.infer<typeof TogglePublicLinkSchema>;

export const ExportFormatSchema = z.enum(['pdf', 'excel', 'png']);
export type ExportFormat = z.infer<typeof ExportFormatSchema>;
