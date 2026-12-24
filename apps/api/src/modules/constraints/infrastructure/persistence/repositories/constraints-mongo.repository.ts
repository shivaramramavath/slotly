import { Inject, Injectable } from '@nestjs/common';
import type { MongoClient } from 'mongodb';
import { BaseRepository } from '../../../../../infrastructure/database/mongodb/base.repository.js';
import { MONGO_CLIENT } from '../../../../../infrastructure/database/database.module.js';
import type { ConstraintSetEntity } from '../../../domain/entities.js';
import type { IConstraintSetsRepository } from '../../../application/interfaces/constraints.ports.js';

@Injectable()
export class ConstraintsMongoRepository
  extends BaseRepository<ConstraintSetEntity>
  implements IConstraintSetsRepository
{
  constructor(@Inject(MONGO_CLIENT) client: MongoClient) {
    super(client.db(), 'constraint_sets');
  }

  async findLatestByProject(
    institutionId: string,
    projectId: string,
  ): Promise<ConstraintSetEntity | null> {
    const docs = await this.col
      .find({ institutionId, projectId, deletedAt: null })
      .sort({ version: -1 })
      .limit(1)
      .toArray();
    return docs[0] ?? null;
  }

  async saveNewVersion(entity: ConstraintSetEntity): Promise<ConstraintSetEntity> {
    return this.insert(entity.institutionId, entity);
  }
}
