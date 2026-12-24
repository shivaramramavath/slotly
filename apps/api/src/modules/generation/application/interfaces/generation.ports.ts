import type { GenerationRunEntity, TimetableDraftVersionEntity } from '../../domain/entities.js';

export const GENERATION_TOKENS = {
  REPO: Symbol('GENERATION_RUNS_REPO'),
  TIMETABLE_VERSIONS_REPO: Symbol('TIMETABLE_VERSIONS_REPO'),
  CANCEL_SIGNAL: Symbol('GENERATION_CANCEL_SIGNAL'),
  PROGRESS_PUBLISHER: Symbol('GENERATION_PROGRESS_PUBLISHER'),
} as const;

export interface IGenerationRunsRepository {
  create(run: GenerationRunEntity): Promise<GenerationRunEntity>;
  findById(institutionId: string, runId: string): Promise<GenerationRunEntity | null>;
  findByRunCode(institutionId: string, projectId: string, runCode: string): Promise<GenerationRunEntity | null>;
  listByProject(institutionId: string, projectId: string): Promise<GenerationRunEntity[]>;
  listActiveByInstitution(institutionId: string): Promise<GenerationRunEntity[]>;
  countByProject(institutionId: string, projectId: string): Promise<number>;
  updateRun(institutionId: string, runId: string, patch: Partial<GenerationRunEntity>): Promise<void>;
}

export interface ITimetableVersionsRepository {
  create(version: TimetableDraftVersionEntity): Promise<TimetableDraftVersionEntity>;
  countByProject(institutionId: string, projectId: string): Promise<number>;
}

export interface IGenerationCancelSignal {
  setCancel(runId: string): Promise<void>;
  isCancelled(runId: string): Promise<boolean>;
}

export interface GenerationProgressEvent {
  institutionId: string;
  runId: string;
  status: string;
  overallProgress: number;
  stages?: GenerationRunEntity['stages'];
  sectionStatuses?: GenerationRunEntity['sectionStatuses'];
  logs?: string[];
}

export interface IGenerationProgressPublisher {
  publish(event: GenerationProgressEvent): Promise<void>;
}
