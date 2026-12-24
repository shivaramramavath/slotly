import { Inject, Injectable } from '@nestjs/common';
import type { Redis } from 'ioredis';
import type { MongoClient } from 'mongodb';
import { BaseRepository } from '../../../../../infrastructure/database/mongodb/base.repository.js';
import { REDIS_CLIENT } from '../../../../../infrastructure/cache/cache.module.js';
import { MONGO_CLIENT } from '../../../../../infrastructure/database/database.module.js';
import type { GenerationRunEntity, TimetableDraftVersionEntity } from '../../../domain/entities.js';
import type {
  GenerationProgressEvent,
  IGenerationCancelSignal,
  IGenerationProgressPublisher,
  IGenerationRunsRepository,
  ITimetableVersionsRepository,
} from '../../../application/interfaces/generation.ports.js';

@Injectable()
export class GenerationMongoRepository
  extends BaseRepository<GenerationRunEntity>
  implements IGenerationRunsRepository
{
  constructor(@Inject(MONGO_CLIENT) client: MongoClient) {
    super(client.db(), 'generation_runs');
  }

  async create(run: GenerationRunEntity): Promise<GenerationRunEntity> {
    return this.insert(run.institutionId, run);
  }

  override async findById(institutionId: string, runId: string): Promise<GenerationRunEntity | null> {
    return super.findById(institutionId, runId);
  }

  async findByRunCode(
    institutionId: string,
    projectId: string,
    runCode: string,
  ): Promise<GenerationRunEntity | null> {
    return this.col.findOne({ institutionId, projectId, runCode, deletedAt: null });
  }

  async listByProject(institutionId: string, projectId: string): Promise<GenerationRunEntity[]> {
    return this.col
      .find({ institutionId, projectId, deletedAt: null })
      .sort({ createdAt: -1 })
      .limit(50)
      .toArray();
  }

  async listActiveByInstitution(institutionId: string): Promise<GenerationRunEntity[]> {
    return this.col
      .find({
        institutionId,
        deletedAt: null,
        status: { $in: ['Queued', 'Starting', 'Running', 'Optimizing', 'Final validation'] },
      })
      .sort({ createdAt: -1 })
      .limit(10)
      .toArray();
  }

  async countByProject(institutionId: string, projectId: string): Promise<number> {
    return this.col.countDocuments({ institutionId, projectId, deletedAt: null });
  }

  async updateRun(
    institutionId: string,
    runId: string,
    patch: Partial<GenerationRunEntity>,
  ): Promise<void> {
    await this.col.updateOne(
      { institutionId, _id: runId, deletedAt: null },
      { $set: { ...patch, updatedAt: new Date() } },
    );
  }
}

@Injectable()
export class TimetableVersionsMongoRepository
  extends BaseRepository<TimetableDraftVersionEntity>
  implements ITimetableVersionsRepository
{
  constructor(@Inject(MONGO_CLIENT) client: MongoClient) {
    super(client.db(), 'timetable_versions');
  }

  async create(version: TimetableDraftVersionEntity): Promise<TimetableDraftVersionEntity> {
    return this.insert(version.institutionId, version);
  }

  async countByProject(institutionId: string, projectId: string): Promise<number> {
    return this.col.countDocuments({ institutionId, projectId, deletedAt: null });
  }
}

@Injectable()
export class RedisGenerationCancelSignal implements IGenerationCancelSignal {
  constructor(@Inject(REDIS_CLIENT) private readonly redis: Redis) {}

  async setCancel(runId: string): Promise<void> {
    await this.redis.set(`slotly:gen_cancel:${runId}`, '1', 'EX', 3600);
  }

  async isCancelled(runId: string): Promise<boolean> {
    const val = await this.redis.get(`slotly:gen_cancel:${runId}`);
    return Boolean(val);
  }
}

@Injectable()
export class RedisGenerationProgressPublisher implements IGenerationProgressPublisher {
  constructor(@Inject(REDIS_CLIENT) private readonly redis: Redis) {}

  async publish(event: GenerationProgressEvent): Promise<void> {
    await this.redis.publish(`slotly:gen_progress:${event.runId}`, JSON.stringify(event));
  }
}
