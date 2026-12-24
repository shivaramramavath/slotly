import type { ConstraintSetEntity } from '../../domain/entities.js';

export { CONSTRAINTS_TOKENS } from '../../constraints.tokens.js';

export interface IConstraintSetsRepository {
  findLatestByProject(institutionId: string, projectId: string): Promise<ConstraintSetEntity | null>;
  saveNewVersion(entity: ConstraintSetEntity): Promise<ConstraintSetEntity>;
}
