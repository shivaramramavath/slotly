import { z } from 'zod';
import { RoleSchema } from './roles.js';

export const InstitutionTypeSchema = z.enum([
  'University',
  'College',
  'School',
  'Coaching Centre',
  'Sections Only',
  'Custom',
]);
export type InstitutionType = z.infer<typeof InstitutionTypeSchema>;

export const StructureLevelKeySchema = z.enum([
  'institution',
  'department',
  'program',
  'yearOfStudy',
  'semester',
  'class',
  'course',
  'section',
  'batch',
]);
export type StructureLevelKey = z.infer<typeof StructureLevelKeySchema>;

export const StructureLevelSchema = z.object({
  key: StructureLevelKeySchema,
  label: z.string().trim().min(1).max(40),
  originalLabel: z.string().trim().min(1).max(40),
  required: z.boolean(),
  enabled: z.boolean(),
  order: z.number().int().nonnegative(),
});
export type StructureLevel = z.infer<typeof StructureLevelSchema>;

export const WorkingDaySchema = z.enum([
  'Mon',
  'Tue',
  'Wed',
  'Thu',
  'Fri',
  'Sat',
  'Sun',
]);
export type WorkingDay = z.infer<typeof WorkingDaySchema>;

export const TimingSlotTypeSchema = z.enum(['period', 'break', 'lunch']);
export type TimingSlotType = z.infer<typeof TimingSlotTypeSchema>;

export const TimingSlotSchema = z.object({
  id: z.string().min(1),
  type: TimingSlotTypeSchema,
  label: z.string().trim().min(1).max(40),
  durationMinutes: z.number().int().min(1).max(300),
  startTime: z.string().regex(/^\d{2}:\d{2}$/),
  endTime: z.string().regex(/^\d{2}:\d{2}$/),
  order: z.number().int().nonnegative(),
});
export type TimingSlot = z.infer<typeof TimingSlotSchema>;

export const TimetableDefaultsSchema = z.object({
  workingDays: z.array(WorkingDaySchema).min(1, 'At least one working day is required'),
  dayStart: z.string().regex(/^\d{2}:\d{2}$/),
  periodsPerDay: z.number().int().min(1).max(16),
  periodDuration: z.number().int().min(10).max(180),
  timings: z.array(TimingSlotSchema).min(1),
});
export type TimetableDefaults = z.infer<typeof TimetableDefaultsSchema>;

export const StructureNodeSchema = z.object({
  id: z.string().min(1),
  parentId: z.string().nullable(),
  levelKey: StructureLevelKeySchema,
  name: z.string().trim().min(1).max(100),
  code: z.string().trim().max(24).optional(),
  strength: z.number().int().positive().max(1000).optional(),
});
export type StructureNode = z.infer<typeof StructureNodeSchema>;

export const InstitutionStructureInputSchema = z.object({
  type: InstitutionTypeSchema,
  academicYear: z.string().trim().min(2).max(40),
  currentTerm: z.string().trim().min(2).max(40),
  yearOfStudyLabel: z.string().trim().max(60).default('1st to 4th'),
  semesterLabel: z.string().trim().max(60).default('1 to 8'),
  levels: z.array(StructureLevelSchema).min(2),
  nodes: z.array(StructureNodeSchema),
  timetableDefaults: TimetableDefaultsSchema,
});
export type InstitutionStructureInput = z.infer<typeof InstitutionStructureInputSchema>;

export const DefaultsDiffItemSchema = z.object({
  field: z.string(),
  before: z.string(),
  after: z.string(),
  changed: z.boolean(),
});
export type DefaultsDiffItem = z.infer<typeof DefaultsDiffItemSchema>;

export const WizardStepStatusSchema = z.enum(['NOT_STARTED', 'IN_PROGRESS', 'DONE']);
export type WizardStepStatus = z.infer<typeof WizardStepStatusSchema>;

export const SetupProgressSchema = z.object({
  profile: WizardStepStatusSchema,
  structure: WizardStepStatusSchema,
  resources: WizardStepStatusSchema,
  firstProject: WizardStepStatusSchema,
  completedAt: z.string().datetime().nullable(),
  dismissed: z.boolean().default(false),
});
export type SetupProgress = z.infer<typeof SetupProgressSchema>;

export const UpdateInstitutionProfileSchema = z.object({
  name: z.string().trim().min(2).max(160),
  shortCode: z.string().trim().min(2).max(12),
  type: InstitutionTypeSchema,
  academicYearStartMonth: z.string().trim().min(3).max(20).optional(),
  address: z.string().trim().max(250).optional(),
  contactEmail: z.string().trim().email().optional().or(z.literal('')),
  contactPhone: z.string().trim().max(40).optional(),
  website: z.string().trim().max(160).optional(),
});
export type UpdateInstitutionProfile = z.infer<typeof UpdateInstitutionProfileSchema>;

export const TransferOwnershipSchema = z.object({
  newOwnerUserId: z.string().min(1),
  confirmed: z.literal(true),
});
export type TransferOwnership = z.infer<typeof TransferOwnershipSchema>;

export const DeleteInstitutionSchema = z.object({
  confirmName: z.string().trim().min(1),
});
export type DeleteInstitution = z.infer<typeof DeleteInstitutionSchema>;

export const PeopleTabSchema = z.enum([
  'all',
  'designers',
  'faculty',
  'students',
  'viewers',
]);
export type PeopleTab = z.infer<typeof PeopleTabSchema>;

export const PeopleListQuerySchema = z.object({
  tab: PeopleTabSchema.default('all'),
  search: z.string().trim().optional(),
  status: z.string().trim().optional(),
  departmentId: z.string().trim().optional(),
  sectionId: z.string().trim().optional(),
});
export type PeopleListQuery = z.infer<typeof PeopleListQuerySchema>;

export const AddPersonRequestSchema = z.object({
  role: z.enum(['DESIGNER', 'FACULTY', 'STUDENT', 'VIEWER']),
  fullName: z.string().trim().min(2).max(120),
  email: z.string().trim().email().toLowerCase(),
  message: z.string().trim().max(500).optional(),
  expiryDays: z.number().int().min(1).max(30).default(7),
  facultyProfileId: z.string().optional(),
  rollNumber: z.string().trim().max(40).optional(),
  sectionId: z.string().optional(),
  viewerScope: z
    .object({
      projectIds: z.array(z.string()).default([]),
      term: z.string().optional(),
      sectionIds: z.array(z.string()).default([]),
    })
    .optional(),
});
export type AddPersonRequest = z.infer<typeof AddPersonRequestSchema>;

export const ChangePersonRoleSchema = z.object({
  role: z.enum(['DESIGNER', 'FACULTY', 'STUDENT', 'VIEWER']),
});
export type ChangePersonRole = z.infer<typeof ChangePersonRoleSchema>;

export const FirstProjectStubInputSchema = z.object({
  name: z.string().trim().min(2).max(140),
  term: z.string().trim().min(2).max(60),
  departmentOrScope: z.string().trim().max(120).optional(),
});
export type FirstProjectStubInput = z.infer<typeof FirstProjectStubInputSchema>;

export const AuditLogQuerySchema = z.object({
  actorId: z.string().optional(),
  action: z.string().optional(),
  from: z.string().optional(),
  to: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(200).default(50),
});
export type AuditLogQuery = z.infer<typeof AuditLogQuerySchema>;

export { RoleSchema };
