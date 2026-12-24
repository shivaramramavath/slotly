import { Inject, Injectable } from '@nestjs/common';
import type { MongoClient } from 'mongodb';
import { MONGO_CLIENT } from '../../../../../infrastructure/database/database.module.js';
import type { IPublishTransactionStore } from '../../../application/interfaces/publishing.ports.js';

@Injectable()
export class PublishMongoTransactionStore implements IPublishTransactionStore {
  constructor(@Inject(MONGO_CLIENT) private readonly mongo: MongoClient) {}

  async commitPublish(params: {
    institutionId: string;
    projectId: string;
    versionId: string;
    prevPublishedId: string | null;
    actorId: string;
    actorName: string;
    now: Date;
  }): Promise<void> {
    const db = this.mongo.db();
    const versionsCol = db.collection<{ _id: string } & Record<string, unknown>>(
      'timetable_versions',
    );
    const projectsCol = db.collection<{ _id: string } & Record<string, unknown>>('projects');

    if (params.prevPublishedId) {
      await versionsCol.updateOne(
        { institutionId: params.institutionId, _id: params.prevPublishedId },
        { $set: { status: 'Archived', updatedAt: params.now } },
      );
    }
    await versionsCol.updateOne(
      { institutionId: params.institutionId, _id: params.versionId },
      {
        $set: {
          status: 'Published',
          publishedAt: params.now,
          publishedBy: params.actorId,
          publishedByName: params.actorName,
          updatedAt: params.now,
        },
      },
    );
    await projectsCol.updateOne(
      { institutionId: params.institutionId, _id: params.projectId },
      { $set: { status: 'PUBLISHED', updatedAt: params.now } },
    );
  }
}
