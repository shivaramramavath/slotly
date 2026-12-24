import type { InstitutionStructureEntity } from '../../domain/entities.js';

export interface IStructureRepository {
  findByInstitution(institutionId: string): Promise<InstitutionStructureEntity | null>;
  insert(
    institutionId: string,
    doc: Omit<
      InstitutionStructureEntity,
      '_id' | 'institutionId' | 'v' | 'deletedAt' | 'createdAt' | 'updatedAt'
    >,
  ): Promise<InstitutionStructureEntity>;
  updateWithVersion(
    institutionId: string,
    id: string,
    expectedV: number,
    patch: Partial<Omit<InstitutionStructureEntity, '_id' | 'institutionId' | 'v'>>,
  ): Promise<InstitutionStructureEntity | null>;
}
