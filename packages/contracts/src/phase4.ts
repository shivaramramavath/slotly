import { z } from 'zod';
import { ProjectStatusSchema } from './roles.js';

export const ProjectStartFromSchema = z.enum(['blank', 'template', 'past_term', 'structure']);
export type ProjectStartFrom = z.infer<typeof ProjectStartFromSchema>;

export const CreateProjectSchema = z.object({
  name: z.string().trim().min(2).max(160),
  term: z.string().trim().min(2).max(60),
  academicYear: z.string().trim().min(2).max(40).default('2026–2027'),
  startDate: z.string().optional(),
  endDate: z.string().optional(),
  department: z.string().optional(),
  program: z.string().optional(),
  startFrom: ProjectStartFromSchema.default('structure'),
  sourceTemplateId: z.string().optional(),
  sourceProjectId: z.string().optional(),
  overrides: z
    .object({
      workingDays: z.array(z.string()).optional(),
      periodsPerDay: z.number().int().min(1).max(16).optional(),
    })
    .optional(),
});
export type CreateProjectInput = z.infer<typeof CreateProjectSchema>;

export const ProjectListQuerySchema = z.object({
  status: ProjectStatusSchema.optional(),
  search: z.string().optional(),
});
export type ProjectListQuery = z.infer<typeof ProjectListQuerySchema>;

export const SubmitBlueprintOpsSchema = z.object({
  baseRev: z.number().int().nonnegative(),
  ops: z.array(z.record(z.unknown())).min(1),
});
export type SubmitBlueprintOpsInput = z.infer<typeof SubmitBlueprintOpsSchema>;

export const TemplateVisibilitySchema = z.enum(['private', 'institution', 'public']);
export type TemplateVisibility = z.infer<typeof TemplateVisibilitySchema>;

export const SaveAsTemplateSchema = z.object({
  projectId: z.string().min(1),
  name: z.string().trim().min(2).max(140),
  description: z.string().trim().max(400).default(''),
  visibility: TemplateVisibilitySchema.default('private'),
  includeConstraints: z.boolean().default(true),
  includeResourceAssignments: z.boolean().default(false),
});
export type SaveAsTemplateInput = z.infer<typeof SaveAsTemplateSchema>;

export const RenameTemplateSchema = z.object({
  name: z.string().trim().min(2).max(140),
});
export type RenameTemplateInput = z.infer<typeof RenameTemplateSchema>;
