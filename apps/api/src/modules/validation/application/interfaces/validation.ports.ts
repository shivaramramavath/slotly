import type { ValidationStage } from '@slotly/validation';
import type { ValidationRunEntity } from '../../domain/entities.js';

export const VALIDATION_TOKENS = {
  REPO: Symbol('VALIDATION_RUNS_REPO'),
} as const;

export interface IValidationRunsRepository {
  create(run: ValidationRunEntity): Promise<ValidationRunEntity>;
  findLatestByProject(
    institutionId: string,
    projectId: string,
    stage?: ValidationStage,
  ): Promise<ValidationRunEntity | null>;
  listByProject(institutionId: string, projectId: string): Promise<ValidationRunEntity[]>;
}
