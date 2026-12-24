import { Inject, Injectable } from '@nestjs/common';
import type { ValidationStage } from '@slotly/validation';
import type { MongoClient } from 'mongodb';
import { BaseRepository } from '../../../../../infrastructure/database/mongodb/base.repository.js';
import { MONGO_CLIENT } from '../../../../../infrastructure/database/database.module.js';
import type { ValidationRunEntity } from '../../../domain/entities.js';
import type { IValidationRunsRepository } from '../../../application/interfaces/validation.ports.js';

@Injectable()
export class ValidationMongoRepository
  extends BaseRepository<ValidationRunEntity>
  implements IValidationRunsRepository
{
  constructor(@Inject(MONGO_CLIENT) client: MongoClient) {
    super(client.db(), 'validation_runs');
  }

  async create(run: ValidationRunEntity): Promise<ValidationRunEntity> {
    return this.insert(run.institutionId, run);
  }

  async findLatestByProject(
    institutionId: string,
    projectId: string,
    stage?: ValidationStage,
  ): Promise<ValidationRunEntity | null> {
    const filter: Record<string, unknown> = { institutionId, projectId, deletedAt: null };
    if (stage) filter.stage = stage;
    const docs = await this.col.find(filter).sort({ createdAt: -1 }).limit(1).toArray();
    return docs[0] ?? null;
  }

  async listByProject(institutionId: string, projectId: string): Promise<ValidationRunEntity[]> {
    return this.col
      .find({ institutionId, projectId, deletedAt: null })
      .sort({ createdAt: -1 })
      .limit(50)
      .toArray();
  }
}
