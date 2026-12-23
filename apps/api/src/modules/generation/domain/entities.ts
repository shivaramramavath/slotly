import type {
  GenerationRunStatus,
  GenerationStageStatus,
  OptimizationPriorities,
  SolverFailureDetail,
  TimetableCell,
} from '@slotly/contracts';
import type { RuleIssue } from '@slotly/validation';
import type { BaseEntity } from '../../../shared/application/interfaces/repository.port.js';

export interface GenerationStageState {
  index: number;
  name: string;
  status: GenerationStageStatus;
  detail?: string;
}

export interface GenerationSectionStatus {
  sectionId: string;
  name: string;
  status: 'PENDING' | 'IN_PROGRESS' | 'COMPLETED' | 'FAILED';
  detail?: string;
}

export interface GenerationAlternative {
  id: string;
  optionKey: string;
  seed: number;
  valid: boolean;
  hardViolations: number;
  warnings: number;
  overallScore: number;
  softPreferenceScore: number;
  softPreferenceTotal: number;
  studentGaps: number;
  highestFacultyLoad: number;
  highestFacultyMax: number;
  workloadBalanceScore: number;
  rank: number | null;
  recommended: boolean;
  cells: TimetableCell[];
  cellsObjectKey?: string;
  issues: RuleIssue[];
}

export interface GenerationRunEntity extends BaseEntity {
  projectId: string;
  projectName: string;
  runCode: string;
  status: GenerationRunStatus;
  overallProgress: number;
  blueprintVersion: number;
  constraintVersion: number;
  resourceSnapshotVersion: number;
  snapshotHash: string;
  seed: number;
  solverVersion?: string;
  alternativesRequested: number;
  priorities: OptimizationPriorities;
  timeLimitMinutes: number;
  notifyInApp: boolean;
  notifyEmail: boolean;
  startedBy: string;
  startedByName: string;
  stages: GenerationStageState[];
  sectionStatuses: GenerationSectionStatus[];
  logs: string[];
  alternatives: GenerationAlternative[];
  recommendationReason?: string;
  failureDetail?: SolverFailureDetail;
  partialResult: boolean;
  partialAllocatedSections: string[];
  partialFailedSections: string[];
  elapsedMs?: number;
  startedAt: Date;
  finishedAt?: Date;
}

export interface TimetableDraftVersionEntity extends BaseEntity {
  projectId: string;
  versionNumber: number;
  label: string;
  status: 'Draft' | 'Validated' | 'Published' | 'Archived';
  rev: number;
  sourceRunId?: string;
  sourceOptionKey?: string;
  cells: TimetableCell[];
  createdBy: string;
}
