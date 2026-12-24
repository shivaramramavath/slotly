import { Inject, Injectable } from '@nestjs/common';
import type { TimetableGridCell } from '@slotly/ops';
import type { MongoClient } from 'mongodb';
import { BaseRepository } from '../../../../../infrastructure/database/mongodb/base.repository.js';
import { MONGO_CLIENT } from '../../../../../infrastructure/database/database.module.js';
import type { TimetableOpLogEntity, TimetableVersionEntity, TimetableVersionStatus } from '../../../domain/entities.js';
import type { ITimetableOpsRepository, ITimetableVersionsStore } from '../../../application/interfaces/timetables.ports.js';

@Injectable()
export class TimetableVersionsMongoStore
  extends BaseRepository<TimetableVersionEntity>
  implements ITimetableVersionsStore
{
  constructor(@Inject(MONGO_CLIENT) client: MongoClient) {
    super(client.db(), 'timetable_versions');
  }

  override async findById(
    institutionId: string,
    versionId: string,
  ): Promise<TimetableVersionEntity | null> {
    return super.findById(institutionId, versionId);
  }

  async findLatestDraft(
    institutionId: string,
    projectId: string,
  ): Promise<TimetableVersionEntity | null> {
    const docs = await this.col
      .find({ institutionId, projectId, status: 'Draft', deletedAt: null })
      .sort({ createdAt: -1 })
      .limit(1)
      .toArray();
    return docs[0] ?? null;
  }

  async findPublished(
    institutionId: string,
    projectId: string,
  ): Promise<TimetableVersionEntity | null> {
    return this.col.findOne({ institutionId, projectId, status: 'Published', deletedAt: null });
  }

  async findByPublicToken(token: string): Promise<TimetableVersionEntity | null> {
    return this.col.findOne({
      publicShareEnabled: true,
      publicShareToken: token,
      status: 'Published',
      deletedAt: null,
    });
  }

  async listByProject(
    institutionId: string,
    projectId: string,
  ): Promise<TimetableVersionEntity[]> {
    return this.col
      .find({ institutionId, projectId, deletedAt: null })
      .sort({ versionNumber: -1, createdAt: -1 })
      .toArray();
  }

  async countByProject(institutionId: string, projectId: string): Promise<number> {
    return this.col.countDocuments({ institutionId, projectId, deletedAt: null });
  }

  async create(
    version: Omit<
      TimetableVersionEntity,
      '_id' | 'v' | 'deletedAt' | 'createdAt' | 'updatedAt'
    >,
  ): Promise<TimetableVersionEntity> {
    return this.insert(version.institutionId, {
      ...version,
      rev: version.rev ?? 0,
    });
  }

  async updateDraftGrid(
    institutionId: string,
    draftId: string,
    rev: number,
    cells: TimetableGridCell[],
  ): Promise<void> {
    await this.col.updateOne(
      { institutionId, _id: draftId, status: 'Draft', deletedAt: null },
      { $set: { rev, cells, updatedAt: new Date() } },
    );
  }

  async updateFields(
    institutionId: string,
    versionId: string,
    patch: Partial<TimetableVersionEntity>,
  ): Promise<void> {
    await this.col.updateOne(
      { institutionId, _id: versionId, deletedAt: null },
      { $set: { ...patch, updatedAt: new Date() } },
    );
  }

  async updateStatus(
    institutionId: string,
    versionId: string,
    status: TimetableVersionStatus,
    extra: Partial<TimetableVersionEntity> = {},
  ): Promise<void> {
    await this.col.updateOne(
      { institutionId, _id: versionId, deletedAt: null },
      { $set: { status, ...extra, updatedAt: new Date() } },
    );
  }
}

@Injectable()
export class TimetableOpsMongoRepository
  extends BaseRepository<TimetableOpLogEntity>
  implements ITimetableOpsRepository
{
  constructor(@Inject(MONGO_CLIENT) client: MongoClient) {
    super(client.db(), 'tt_ops');
  }

  async appendOpsWithMajority(
    entries: Omit<
      TimetableOpLogEntity,
      '_id' | 'v' | 'deletedAt' | 'createdAt' | 'updatedAt'
    >[],
  ): Promise<void> {
    if (entries.length === 0) return;
    const now = new Date();
    const docs = entries.map((e) => ({
      ...e,
      _id: this.idGen.nextId(),
      v: 1,
      deletedAt: null,
      createdAt: now,
      updatedAt: now,
    }));
    await this.col.insertMany(docs, { writeConcern: { w: 'majority' } });
  }

  async listOpsSince(
    institutionId: string,
    draftId: string,
    sinceRev: number,
  ): Promise<TimetableOpLogEntity[]> {
    return this.col
      .find({ institutionId, draftId, seq: { $gt: sinceRev }, deletedAt: null })
      .sort({ seq: 1 })
      .toArray();
  }

  async hasOpId(institutionId: string, draftId: string, opId: string): Promise<boolean> {
    const doc = await this.col.findOne({ institutionId, draftId, opId, deletedAt: null });
    return Boolean(doc);
  }
}
