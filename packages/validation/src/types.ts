export type IssueSeverity = 'error' | 'warning' | 'info';
export type ValidationStage = 'blueprint' | 'candidate' | 'final';

export interface SuggestedFix {
  label: string;
  step?: number;
  action?: string;
}

export interface RuleIssue {
  ruleId: string;
  severity: IssueSeverity;
  stage: ValidationStage;
  group: string;
  message: string;
  entityRefs: string[];
  suggestedFixes: SuggestedFix[];
}

export interface UnavailableSlot {
  day: string;
  period: number;
}

export interface SnapshotFaculty {
  id: string;
  facultyId: string;
  name: string;
  department: string;
  qualifiedSubjectIds: string[];
  maxPeriods: number;
  unavailableCount: number;
  unavailableSlots?: UnavailableSlot[];
  archived: boolean;
}

export interface SnapshotSubject {
  id: string;
  code: string;
  name: string;
  requiredRoomType: string;
  requiredEquipment: string[];
  archived: boolean;
}

export interface SnapshotRoom {
  id: string;
  name: string;
  type: string;
  capacity: number;
  equipment: string[];
  unavailableSlots?: UnavailableSlot[];
  archived: boolean;
}

export interface ValidationSnapshot {
  faculty: SnapshotFaculty[];
  subjects: SnapshotSubject[];
  rooms: SnapshotRoom[];
  workingDays?: string[];
  periodsPerDay?: number;
}

export interface TimetableGridCell {
  sectionId: string;
  day: string;
  period: number;
  subjectId: string;
  facultyId: string;
  roomId: string;
  locked?: boolean;
}

export interface CandidateConstraintOptions {
  workloadHardLimitEnabled?: boolean;
  facultyMaxPeriodsPerDay?: number;
  facultyMaxConsecutive?: number;
  sectionMaxPeriodsPerDay?: number;
  sectionMaxConsecutive?: number;
  labRequiredConsecutive?: number;
  enabledSoftPreferences?: string[];
}

export interface CandidateMetrics {
  overallScore: number;
  softPreferenceScore: number;
  softPreferenceTotal: number;
  studentGaps: number;
  highestFacultyLoad: number;
  highestFacultyMax: number;
  workloadBalanceScore: number;
}

export interface CandidateValidationReport {
  valid: boolean;
  stage: 'candidate' | 'final';
  hardViolationCount: number;
  warningCount: number;
  infoCount: number;
  issues: RuleIssue[];
  metrics: CandidateMetrics;
}

export interface BlueprintValidationReport {
  valid: boolean;
  readinessPercent: number;
  blockingCount: number;
  warningCount: number;
  optionalCount: number;
  issues: RuleIssue[];
}
