import type { ConstraintSetEntity } from '../../domain/entities.js';

export const CONSTRAINTS_TOKENS = {
  REPO: Symbol('CONSTRAINTS_REPO'),
} as const;

export interface IConstraintSetsRepository {
  findLatestByProject(institutionId: string, projectId: string): Promise<ConstraintSetEntity | null>;
  saveNewVersion(entity: ConstraintSetEntity): Promise<ConstraintSetEntity>;
}
