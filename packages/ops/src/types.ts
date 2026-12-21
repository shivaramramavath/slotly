import { z } from 'zod';

export const CURRENT_OP_SCHEMA_VERSION = 1;

export const OpMetaSchema = z.object({
  opId: z.string().min(1),
  schemaVersion: z.number().int().positive().default(CURRENT_OP_SCHEMA_VERSION),
  actorId: z.string().min(1),
  ts: z.string().datetime().optional(),
});

export const BlueprintOpSchema = z.discriminatedUnion('type', [
  OpMetaSchema.extend({
    type: z.literal('setScope'),
    scope: z.object({
      departmentIds: z.array(z.string()).default([]),
      programIds: z.array(z.string()).default([]),
      yearOfStudy: z.string().default('3rd Year'),
      semester: z.string().default('5th Semester'),
      academicYear: z.string().default('2026–2027'),
      term: z.string().default('Autumn 2026'),
    }),
  }),
  OpMetaSchema.extend({
    type: z.literal('setStrength'),
    sectionId: z.string().min(1),
    strength: z.number().int().positive().max(1000),
  }),
  OpMetaSchema.extend({
    type: z.literal('addSection'),
    sectionId: z.string().min(1),
    name: z.string().trim().min(1).max(80),
    strength: z.number().int().positive().max(1000),
    previousStrength: z.number().int().nonnegative().optional(),
  }),
  OpMetaSchema.extend({
    type: z.literal('removeSection'),
    sectionId: z.string().min(1),
  }),
  OpMetaSchema.extend({
    type: z.literal('renameSection'),
    sectionId: z.string().min(1),
    name: z.string().trim().min(1).max(80),
  }),
  OpMetaSchema.extend({
    type: z.literal('splitSection'),
    sourceSectionId: z.string().min(1),
    targetSections: z.array(
      z.object({
        sectionId: z.string().min(1),
        name: z.string().min(1),
        strength: z.number().int().positive(),
      }),
    ).min(2),
  }),
  OpMetaSchema.extend({
    type: z.literal('mergeSections'),
    sourceSectionIds: z.array(z.string().min(1)).min(2),
    targetSectionId: z.string().min(1),
    name: z.string().min(1),
  }),
  OpMetaSchema.extend({
    type: z.literal('addBatch'),
    sectionId: z.string().min(1),
    batchId: z.string().min(1),
    name: z.string().min(1),
    strength: z.number().int().positive(),
  }),
  OpMetaSchema.extend({
    type: z.literal('setCurriculumSource'),
    source: z.enum(['existing', 'past_term', 'new']),
  }),
  OpMetaSchema.extend({
    type: z.literal('addSubject'),
    subjectId: z.string().min(1),
    code: z.string().min(1),
    name: z.string().min(1),
    periodsPerWeek: z.number().int().positive(),
    consecutivePeriods: z.number().int().positive().default(1),
    requiredRoomType: z.string().default('classroom'),
    requiredEquipment: z.array(z.string()).default([]),
    isRequired: z.boolean().default(true),
  }),
  OpMetaSchema.extend({
    type: z.literal('removeSubject'),
    subjectId: z.string().min(1),
  }),
  OpMetaSchema.extend({
    type: z.literal('setPeriodsPerWeek'),
    subjectId: z.string().min(1),
    periodsPerWeek: z.number().int().positive().max(30),
  }),
  OpMetaSchema.extend({
    type: z.literal('assignFaculty'),
    subjectId: z.string().min(1),
    facultyId: z.string().nullable(),
    source: z.enum(['manual', 'auto', 'reused']).default('manual'),
  }),
  OpMetaSchema.extend({
    type: z.literal('assignRoom'),
    subjectId: z.string().min(1),
    roomId: z.string().nullable(),
    source: z.enum(['manual', 'auto', 'reused']).default('manual'),
  }),
  OpMetaSchema.extend({
    type: z.literal('setFixedRoom'),
    sectionId: z.string().min(1),
    roomId: z.string().nullable(),
  }),
  OpMetaSchema.extend({
    type: z.literal('setElectiveGroup'),
    subjectId: z.string().min(1),
    electiveGroup: z.string().nullable(),
  }),
  OpMetaSchema.extend({
    type: z.literal('setProjectOverride'),
    key: z.string().min(1),
    value: z.unknown(),
  }),
  OpMetaSchema.extend({
    type: z.literal('setAdvanced'),
    patch: z.record(z.unknown()),
  }),
  OpMetaSchema.extend({
    type: z.literal('createNodeLayout'),
    nodeId: z.string().min(1),
    x: z.number(),
    y: z.number(),
  }),
]);

export type BlueprintOp = z.infer<typeof BlueprintOpSchema>;

export interface BlueprintSection {
  sectionId: string;
  name: string;
  strength: number;
  previousStrength?: number;
  fixedRoomId: string | null;
  batches: Array<{ batchId: string; name: string; strength: number }>;
}

export interface BlueprintSubjectEntry {
  subjectId: string;
  code: string;
  name: string;
  periodsPerWeek: number;
  consecutivePeriods: number;
  requiredRoomType: string;
  requiredEquipment: string[];
  isRequired: boolean;
  assignedFacultyId: string | null;
  facultyAssignSource?: 'manual' | 'auto' | 'reused';
  assignedRoomId: string | null;
  roomAssignSource?: 'manual' | 'auto' | 'reused';
  electiveGroup: string | null;
}

export interface BlueprintDocumentState {
  rev: number;
  scope: {
    departmentIds: string[];
    programIds: string[];
    yearOfStudy: string;
    semester: string;
    academicYear: string;
    term: string;
  };
  sections: BlueprintSection[];
  curriculumSource: 'existing' | 'past_term' | 'new';
  subjects: BlueprintSubjectEntry[];
  missingRequiredSubjects: string[];
  overrides: Record<string, unknown>;
  advanced: Record<string, unknown>;
  layoutPositions: Record<string, { x: number; y: number }>;
}
