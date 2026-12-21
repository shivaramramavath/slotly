import { z } from 'zod';

export const HARD_RULE_IDS = [
  'HARD_NO_FACULTY_CONFLICT',
  'HARD_NO_ROOM_CONFLICT',
  'HARD_NO_SECTION_CONFLICT',
  'HARD_FACULTY_AVAILABILITY',
  'HARD_ROOM_AVAILABILITY',
  'HARD_FIXED_CLASSROOM',
  'HARD_CONSECUTIVE_LAB_BLOCKS',
  'HARD_ROOM_CAPACITY',
  'HARD_ROOM_TYPE_EQUIPMENT',
  'HARD_FACULTY_QUALIFIED',
  'HARD_ALL_MANDATORY_PERIODS',
  'HARD_FACULTY_WORKLOAD_LIMIT',
] as const;

export type HardRuleId = (typeof HARD_RULE_IDS)[number];

export const SOFT_PREFERENCE_IDS = [
  'SOFT_BALANCE_FACULTY_WORKLOAD',
  'SOFT_MINIMISE_STUDENT_GAPS',
  'SOFT_SPREAD_SUBJECTS_EVENLY',
  'SOFT_AVOID_DIFFICULT_IN_ROW',
  'SOFT_AVOID_LABS_LAST_PERIOD',
  'SOFT_MINIMISE_ROOM_CHANGES',
  'SOFT_DISTRIBUTE_DIFFERENT_DAYS',
  'SOFT_RESPECT_PREFERRED_PERIODS',
] as const;

export type SoftPreferenceId = (typeof SOFT_PREFERENCE_IDS)[number];

export const SoftPrioritySchema = z.enum(['High', 'Medium', 'Low']);
export type SoftPriority = z.infer<typeof SoftPrioritySchema>;

export const ConstraintRuleTypeSchema = z.enum(['REQUIRED', 'CONFIGURABLE', 'OPTIONAL']);
export type ConstraintRuleType = z.infer<typeof ConstraintRuleTypeSchema>;

export const ConstraintSourceSchema = z.enum(['INHERITED', 'OVERRIDDEN', 'OPTIONAL']);
export type ConstraintSource = z.infer<typeof ConstraintSourceSchema>;

export const HardRuleConfigSchema = z.object({
  id: z.enum(HARD_RULE_IDS),
  title: z.string(),
  description: z.string(),
  enabled: z.boolean(),
  type: z.enum(['REQUIRED', 'CONFIGURABLE']),
  source: z.enum(['INHERITED', 'OVERRIDDEN']),
});
export type HardRuleConfig = z.infer<typeof HardRuleConfigSchema>;

export const SoftPreferenceConfigSchema = z.object({
  id: z.enum(SOFT_PREFERENCE_IDS),
  title: z.string(),
  enabled: z.boolean(),
  priority: SoftPrioritySchema.nullable(),
  source: ConstraintSourceSchema,
});
export type SoftPreferenceConfig = z.infer<typeof SoftPreferenceConfigSchema>;

export const LimitGroupSchema = z.enum(['SECTION', 'FACULTY', 'LABORATORY']);
export type LimitGroup = z.infer<typeof LimitGroupSchema>;

export const ConstraintLimitSchema = z.object({
  key: z.string(),
  group: LimitGroupSchema,
  label: z.string(),
  description: z.string(),
  current: z.number().int().nonnegative().nullable(),
  type: ConstraintRuleTypeSchema,
  source: ConstraintSourceSchema,
  institutionDefault: z.number().int().nonnegative().nullable(),
  institutionMax: z.number().int().nonnegative().nullable(),
});
export type ConstraintLimit = z.infer<typeof ConstraintLimitSchema>;

export const UpdateConstraintSetSchema = z.object({
  hardRules: z
    .array(
      z.object({
        id: z.enum(HARD_RULE_IDS),
        enabled: z.boolean(),
      }),
    )
    .optional(),
  softPreferences: z
    .array(
      z.object({
        id: z.enum(SOFT_PREFERENCE_IDS),
        enabled: z.boolean(),
        priority: SoftPrioritySchema.nullable(),
      }),
    )
    .optional(),
  limits: z
    .array(
      z.object({
        key: z.string(),
        current: z.number().int().nonnegative().nullable(),
      }),
    )
    .optional(),
});
export type UpdateConstraintSetInput = z.infer<typeof UpdateConstraintSetSchema>;

export const TimetableCellSchema = z.object({
  sectionId: z.string().min(1),
  day: z.string().min(1),
  period: z.number().int().min(1),
  subjectId: z.string().min(1),
  facultyId: z.string().min(1),
  roomId: z.string().min(1),
  locked: z.boolean().default(false),
});
export type TimetableCell = z.infer<typeof TimetableCellSchema>;

export const OptimizationPrioritiesSchema = z.object({
  workloadBalance: SoftPrioritySchema.default('High'),
  studentGaps: SoftPrioritySchema.default('Medium'),
  evenDistribution: SoftPrioritySchema.default('Medium'),
  roomUtilization: SoftPrioritySchema.default('Medium'),
  labScheduling: SoftPrioritySchema.default('High'),
});
export type OptimizationPriorities = z.infer<typeof OptimizationPrioritiesSchema>;

export const StartGenerationSchema = z.object({
  alternatives: z.number().int().min(1).max(5).default(3),
  priorities: OptimizationPrioritiesSchema.default({}),
  timeLimitMinutes: z.number().int().min(1).max(15).default(2),
  notifyInApp: z.boolean().default(true),
  notifyEmail: z.boolean().default(false),
  seed: z.number().int().nonnegative().optional(),
});
export type StartGenerationInput = z.infer<typeof StartGenerationSchema>;

export const GENERATION_STAGE_NAMES = [
  'Blueprint validation',
  'Resource and availability checks',
  'Candidate timetable generation',
  'Faculty, room and section allocation',
  'Constraint checking for each candidate',
  'Candidate optimization and scoring',
  'Ranking of valid alternatives',
  'Generation completion',
] as const;

export const GenerationStageStatusSchema = z.enum([
  'NOT_STARTED',
  'RUNNING',
  'COMPLETED',
  'FAILED',
]);
export type GenerationStageStatus = z.infer<typeof GenerationStageStatusSchema>;

export const GenerationRunStatusSchema = z.enum([
  'Queued',
  'Starting',
  'Running',
  'Optimizing',
  'Final validation',
  'Completed',
  'Failed',
  'Cancelled',
]);
export type GenerationRunStatus = z.infer<typeof GenerationRunStatusSchema>;

export const SolverCandidateOutputSchema = z.object({
  optionKey: z.string(),
  seed: z.number().int(),
  cells: z.array(TimetableCellSchema),
  solveTimeMs: z.number().nonnegative(),
  objectiveValue: z.number(),
  partial: z.boolean().default(false),
});
export type SolverCandidateOutput = z.infer<typeof SolverCandidateOutputSchema>;

export const SolverFailureSuggestionSchema = z.object({
  label: z.string(),
  actionLabel: z.string(),
  hrefSuffix: z.string(),
});

export const SolverFailureDetailSchema = z.object({
  category: z.string(),
  title: z.string(),
  reason: z.string(),
  sections: z.array(z.string()),
  subject: z.string().optional(),
  faculty: z.string().optional(),
  room: z.string().optional(),
  period: z.string().optional(),
  suggestions: z.array(SolverFailureSuggestionSchema),
});
export type SolverFailureDetail = z.infer<typeof SolverFailureDetailSchema>;

export const SolverSolveResponseSchema = z.object({
  status: z.enum(['COMPLETED', 'INFEASIBLE', 'PARTIAL', 'CANCELLED']),
  snapshotHash: z.string(),
  solverVersion: z.string(),
  seed: z.number().int(),
  candidates: z.array(SolverCandidateOutputSchema).default([]),
  failure: SolverFailureDetailSchema.optional(),
  partialAllocatedSections: z.array(z.string()).default([]),
  partialFailedSections: z.array(z.string()).default([]),
  logs: z.array(z.string()).default([]),
});
export type SolverSolveResponse = z.infer<typeof SolverSolveResponseSchema>;
