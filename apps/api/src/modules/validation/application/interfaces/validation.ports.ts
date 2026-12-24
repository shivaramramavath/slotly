import type { ValidationStage } from '@slotly/validation';
import type { ValidationRunEntity } from '../../domain/entities.js';

export { VALIDATION_TOKENS } from '../../validation.tokens.js';

export interface IValidationRunsRepository {
  create(run: ValidationRunEntity): Promise<ValidationRunEntity>;
  findLatestByProject(
    institutionId: string,
    projectId: string,
    stage?: ValidationStage,
  ): Promise<ValidationRunEntity | null>;
  listByProject(institutionId: string, projectId: string): Promise<ValidationRunEntity[]>;
}
