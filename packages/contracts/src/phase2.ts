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
  currentStep: z.number().int().min(1).max(4).optional(),
  draft: z.record(z.string(), z.unknown()).optional(),
  updatedAt: z.string().datetime().optional(),
});
export type SetupProgress = z.infer<typeof SetupProgressSchema>;

const SHORT_CODE_REGEX = /^[A-Z0-9][A-Z0-9-]{1,11}$/;
const PHONE_REGEX = /^\+?[0-9\s\-()]{7,20}$/;
const WEBSITE_REGEX = /^https?:\/\/.+\..+/i;

export const UpdateInstitutionProfileSchema = z.object({
  name: z.string().trim().min(2, 'Institution name must be at least 2 characters').max(160),
  shortCode: z
    .string()
    .trim()
    .toUpperCase()
    .regex(SHORT_CODE_REGEX, 'Short code must be 2–12 characters (A–Z, 0–9, hyphen)'),
  type: InstitutionTypeSchema,
  academicYearStartMonth: z.string().trim().min(3).max(20).optional(),
  address: z.string().trim().max(500).optional(),
  city: z.string().trim().max(80).optional(),
  state: z.string().trim().max(80).optional(),
  postalCode: z.string().trim().max(24).optional(),
  country: z.string().trim().max(80).optional(),
  contactEmail: z
    .string()
    .trim()
    .email('Enter a valid contact email')
    .optional()
    .or(z.literal('')),
  contactPhone: z
    .string()
    .trim()
    .max(40)
    .refine((v) => v === '' || PHONE_REGEX.test(v), 'Enter a valid phone number')
    .optional(),
  website: z
    .string()
    .trim()
    .max(160)
    .refine((v) => v === '' || WEBSITE_REGEX.test(v), 'Website must start with http:// or https://')
    .optional(),
  expectedVersion: z.number().int().nonnegative().optional(),
});
export type UpdateInstitutionProfile = z.infer<typeof UpdateInstitutionProfileSchema>;

export const WizardStep1SubmitSchema = UpdateInstitutionProfileSchema.extend({
  address: z.string().trim().min(2, 'Address is required').max(500),
  contactEmail: z.string().trim().email('Enter a valid contact email'),
  contactPhone: z
    .string()
    .trim()
    .min(7, 'Enter a valid phone number with country code')
    .max(40)
    .refine((v) => PHONE_REGEX.test(v), 'Enter a valid phone number with country code'),
});
export type WizardStep1Submit = z.infer<typeof WizardStep1SubmitSchema>;

export const WizardDraftSaveSchema = z.object({
  currentStep: z.number().int().min(1).max(4).optional(),
  expectedVersion: z.number().int().nonnegative().optional(),
  step1: z
    .object({
      name: z.string().max(200).optional(),
      shortCode: z.string().max(20).optional(),
      type: InstitutionTypeSchema.optional(),
      address: z.string().max(500).optional(),
      city: z.string().max(80).optional(),
      state: z.string().max(80).optional(),
      postalCode: z.string().max(24).optional(),
      country: z.string().max(80).optional(),
      contactEmail: z.string().max(160).optional(),
      contactPhone: z.string().max(40).optional(),
      website: z.string().max(160).optional(),
    })
    .optional(),
  step4: z
    .object({
      name: z.string().max(160).optional(),
      term: z.string().max(80).optional(),
    })
    .optional(),
});
export type WizardDraftSave = z.infer<typeof WizardDraftSaveSchema>;

const STOP_WORDS = new Set(['of', 'the', 'and', 'for', 'in', 'at', 'to']);

export function suggestShortCode(name: string): string {
  const words = name
    .trim()
    .replace(/[^A-Za-z0-9\s-]/g, ' ')
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) return '';
  const significant = words.filter((w) => !STOP_WORDS.has(w.toLowerCase()));
  const source = significant.length > 0 ? significant : words;
  if (source.length === 1) {
    return source[0]!.slice(0, 6).toUpperCase();
  }
  const initials = source
    .map((w) => w[0] ?? '')
    .join('')
    .toUpperCase()
    .slice(0, 8);
  return initials.length >= 2 ? initials : source.join('').slice(0, 6).toUpperCase();
}

export function normalizePhoneNumber(phone: string, defaultDialCode = '+91'): string {
  const trimmed = phone.trim();
  if (!trimmed) return '';
  const digits = trimmed.replace(/[^\d+]/g, '');
  if (!digits) return '';
  if (digits.startsWith('+')) {
    return `+${digits.slice(1).replace(/\+/g, '')}`;
  }
  const cleanDigits = digits.replace(/^0+/, '');
  const dial = defaultDialCode.startsWith('+') ? defaultDialCode : `+${defaultDialCode}`;
  return `${dial}${cleanDigits}`;
}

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
