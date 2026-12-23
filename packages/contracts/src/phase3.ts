import { z } from 'zod';

export const ResourceKindSchema = z.enum(['faculty', 'subject', 'room']);
export type ResourceKind = z.infer<typeof ResourceKindSchema>;

export const UnavailableCellSchema = z.object({
  day: z.string().min(2),
  slotId: z.string().min(1),
});
export type UnavailableCell = z.infer<typeof UnavailableCellSchema>;

export const FacultyWorkloadSchema = z
  .object({
    minPeriods: z.number().int().min(0).max(60).optional(),
    maxPeriods: z.number().int().min(1).max(60),
    maxConsecutive: z.number().int().min(1).max(12).optional(),
  })
  .refine(
    (w) => w.minPeriods === undefined || w.minPeriods <= w.maxPeriods,
    { message: 'Minimum workload cannot exceed maximum workload', path: ['minPeriods'] },
  );
export type FacultyWorkload = z.infer<typeof FacultyWorkloadSchema>;

export const CreateFacultySchema = z.object({
  facultyId: z.string().trim().min(2).max(32),
  name: z.string().trim().min(2).max(120),
  email: z.string().trim().email().toLowerCase(),
  phone: z.string().trim().max(40).optional(),
  department: z.string().trim().min(1).max(80),
  designation: z.string().trim().min(1).max(80),
  facultyRoom: z.string().trim().max(80).optional(),
  qualifiedSubjectIds: z
    .array(z.string().min(1))
    .max(50, 'At most 50 qualified subjects allowed')
    .transform((ids) => Array.from(new Set(ids)))
    .default([]),
  workload: FacultyWorkloadSchema,
  unavailableCells: z.array(UnavailableCellSchema).default([]),
  loginUserId: z.string().nullable().optional(),
  sendInvite: z.boolean().optional(),
});
export type CreateFacultyInput = z.infer<typeof CreateFacultySchema>;

export const SubjectTypeSchema = z.enum([
  'theory',
  'laboratory',
  'tutorial',
  'seminar',
  'practical',
  'other',
]);
export type SubjectType = z.infer<typeof SubjectTypeSchema>;

export const RoomTypeSchema = z.enum([
  'classroom',
  'laboratory',
  'computer_lab',
  'science_lab',
  'seminar_hall',
  'faculty_room',
  'other',
]);
export type RoomType = z.infer<typeof RoomTypeSchema>;

export const CreateSubjectSchema = z
  .object({
    name: z.string().trim().min(2).max(140),
    code: z.string().trim().min(1).max(32),
    department: z.string().trim().min(1).max(80),
    programScope: z.string().trim().max(80).default('All'),
    yearOfStudy: z.string().trim().max(40).default('All'),
    semester: z.string().trim().max(40).default('All'),
    type: SubjectTypeSchema,
    periodsPerWeek: z.number().int().min(1).max(30),
    consecutivePeriods: z.number().int().min(1).max(8).default(1),
    sessionsPerWeek: z.number().int().min(1).max(30),
    requiredRoomType: RoomTypeSchema.default('classroom'),
    requiredEquipment: z.array(z.string()).default([]),
    minCapacity: z.number().int().min(1).max(1000).optional(),
    electiveGroup: z.string().trim().max(60).optional(),
    eligibleFacultyIds: z.array(z.string()).default([]),
  })
  .refine((s) => s.sessionsPerWeek * s.consecutivePeriods === s.periodsPerWeek, {
    message: 'Sessions per week × consecutive periods must equal periods per week',
    path: ['sessionsPerWeek'],
  });
export type CreateSubjectInput = z.infer<typeof CreateSubjectSchema>;

export const CreateRoomSchema = z.object({
  name: z.string().trim().min(1).max(120),
  number: z.string().trim().min(1).max(40),
  building: z.string().trim().min(1).max(80),
  floor: z.string().trim().min(1).max(24).default('G'),
  capacity: z.number().int().min(1).max(2000),
  ownerDepartment: z.string().trim().min(1).max(80).default('Shared'),
  type: RoomTypeSchema,
  equipment: z.array(z.string()).default([]),
  unavailableCells: z.array(UnavailableCellSchema).default([]),
  fixedForSectionId: z.string().nullable().optional(),
  fixedForTerm: z.string().nullable().optional(),
});
export type CreateRoomInput = z.infer<typeof CreateRoomSchema>;

export const UpdateAvailabilitySchema = z.object({
  unavailableCells: z.array(UnavailableCellSchema),
  expectedV: z.number().int().positive().optional(),
});
export type UpdateAvailabilityInput = z.infer<typeof UpdateAvailabilitySchema>;

export const AvailabilityBulkActionSchema = z.object({
  action: z.enum(['set_all_available', 'mark_day_unavailable', 'copy_day', 'reset']),
  day: z.string().optional(),
  targetDay: z.string().optional(),
  slotIds: z.array(z.string()).optional(),
});
export type AvailabilityBulkAction = z.infer<typeof AvailabilityBulkActionSchema>;

export const ImportModeSchema = z.enum(['add_new_only', 'add_and_update']);
export type ImportMode = z.infer<typeof ImportModeSchema>;

export const ImportRowStatusSchema = z.enum(['ready', 'warning', 'error', 'duplicate']);
export type ImportRowStatus = z.infer<typeof ImportRowStatusSchema>;

export const StageCsvImportSchema = z.object({
  kind: ResourceKindSchema,
  mode: ImportModeSchema.default('add_new_only'),
  fileName: z.string().min(1),
  csvText: z.string().min(1),
});
export type StageCsvImportInput = z.infer<typeof StageCsvImportSchema>;

export const ExecuteImportSchema = z.object({
  importId: z.string().min(1),
  columnMap: z.record(z.string()).optional(),
  rowOverrides: z.record(z.record(z.string())).optional(),
});
export type ExecuteImportInput = z.infer<typeof ExecuteImportSchema>;

export const ExportResourcesSchema = z.object({
  kind: ResourceKindSchema,
  department: z.string().optional(),
  status: z.string().optional(),
  format: z.enum(['csv', 'xlsx']).default('csv'),
});
export type ExportResourcesInput = z.infer<typeof ExportResourcesSchema>;

export const UpdateFacultySchema = CreateFacultySchema.partial().extend({
  expectedV: z.number().int().positive().optional(),
});
export type UpdateFacultyInput = z.infer<typeof UpdateFacultySchema>;

const BaseSubjectObjectSchema = z.object({
  name: z.string().trim().min(2).max(140),
  code: z.string().trim().min(1).max(32),
  department: z.string().trim().min(1).max(80),
  programScope: z.string().trim().max(80),
  yearOfStudy: z.string().trim().max(40),
  semester: z.string().trim().max(40),
  type: SubjectTypeSchema,
  periodsPerWeek: z.number().int().min(1).max(30),
  consecutivePeriods: z.number().int().min(1).max(8),
  sessionsPerWeek: z.number().int().min(1).max(30),
  requiredRoomType: RoomTypeSchema,
  requiredEquipment: z.array(z.string()),
  minCapacity: z.number().int().min(1).max(1000).optional(),
  electiveGroup: z.string().trim().max(60).optional(),
  eligibleFacultyIds: z.array(z.string()),
});

export const UpdateSubjectSchema = BaseSubjectObjectSchema.partial()
  .extend({
    expectedV: z.number().int().positive().optional(),
  })
  .refine(
    (s) =>
      s.periodsPerWeek === undefined ||
      s.consecutivePeriods === undefined ||
      s.sessionsPerWeek === undefined ||
      s.sessionsPerWeek * s.consecutivePeriods === s.periodsPerWeek,
    {
      message: 'Sessions per week × consecutive periods must equal periods per week',
      path: ['sessionsPerWeek'],
    },
  );
export type UpdateSubjectInput = z.infer<typeof UpdateSubjectSchema>;

export const UpdateRoomSchema = CreateRoomSchema.partial().extend({
  expectedV: z.number().int().positive().optional(),
});
export type UpdateRoomInput = z.infer<typeof UpdateRoomSchema>;

export const ResourceListQuerySchema = z.object({
  search: z.string().trim().optional(),
  department: z.string().trim().optional(),
  type: z.string().trim().optional(),
  building: z.string().trim().optional(),
  status: z.enum(['active', 'archived', 'near_limit', 'all']).optional(),
  includeArchived: z.boolean().optional(),
  sortBy: z.enum(['name', 'department', 'createdAt', 'capacity', 'periodsPerWeek']).optional(),
  sortDir: z.enum(['asc', 'desc']).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(25),
});
export type ResourceListQuery = z.infer<typeof ResourceListQuerySchema>;

export const ResourceChangeDecisionSchema = z.object({
  decision: z.enum(['keep', 'update']),
});
export type ResourceChangeDecisionInput = z.infer<typeof ResourceChangeDecisionSchema>;

export const QualifiedSubjectSummarySchema = z.object({
  id: z.string(),
  code: z.string(),
  name: z.string(),
  department: z.string(),
  programScope: z.string(),
  yearOfStudy: z.string(),
  semester: z.string(),
  type: SubjectTypeSchema,
  periodsPerWeek: z.number().int(),
  archived: z.boolean(),
  assignedPeriods: z.number().int().optional(),
  eligibleFacultyCount: z.number().int().optional(),
});
export type QualifiedSubjectSummary = z.infer<typeof QualifiedSubjectSummarySchema>;

export const QualificationRemovalImpactSchema = z.object({
  affectedDrafts: z.array(
    z.object({
      projectId: z.string(),
      projectName: z.string(),
      status: z.string(),
      sectionNames: z.array(z.string()),
      periodsPerWeek: z.number().int(),
    }),
  ),
  publishedCount: z.number().int(),
});
export type QualificationRemovalImpact = z.infer<typeof QualificationRemovalImpactSchema>;

export const FacultyCheckIdResponseSchema = z.object({
  available: z.boolean(),
  usedByName: z.string().optional(),
  usedById: z.string().optional(),
});
export type FacultyCheckIdResponse = z.infer<typeof FacultyCheckIdResponseSchema>;

export const SubjectPickerQuerySchema = z.object({
  search: z.string().trim().optional(),
  department: z.string().trim().optional(),
  programScope: z.string().trim().optional(),
  semester: z.string().trim().optional(),
  type: z.string().trim().optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});
export type SubjectPickerQuery = z.infer<typeof SubjectPickerQuerySchema>;

export const UpdateFacultyQualificationsSchema = z.object({
  qualifiedSubjectIds: z
    .array(z.string().min(1))
    .max(50, 'At most 50 qualified subjects allowed')
    .transform((ids) => Array.from(new Set(ids))),
  expectedV: z.number().int().positive().optional(),
});
export type UpdateFacultyQualificationsInput = z.infer<typeof UpdateFacultyQualificationsSchema>;

export function formatPeriodsToHours(periods: number, periodMinutes = 50): string {
  const safePeriods = Number.isFinite(periods) && periods > 0 ? periods : 0;
  const safeMinutes = Number.isFinite(periodMinutes) && periodMinutes > 0 ? periodMinutes : 50;
  const hours = Math.round((safePeriods * safeMinutes) / 60);
  return `${safePeriods} periods \u2248 ${hours} hours at ${safeMinutes} min`;
}
