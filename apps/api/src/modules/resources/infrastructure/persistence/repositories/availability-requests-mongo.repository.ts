import { Inject, Injectable } from '@nestjs/common';
import type { MongoClient } from 'mongodb';
import { BaseRepository } from '../../../../../infrastructure/database/mongodb/base.repository.js';
import { MONGO_CLIENT } from '../../../../../infrastructure/database/database.module.js';
import type {
  AvailabilityRequestEntity,
  AvailabilitySlot,
  IAvailabilityRequestsRepository,
} from '../../../application/interfaces/availability-requests.port.js';

@Injectable()
export class AvailabilityRequestsMongoRepository
  extends BaseRepository<AvailabilityRequestEntity>
  implements IAvailabilityRequestsRepository
{
  constructor(@Inject(MONGO_CLIENT) client: MongoClient) {
    super(client.db(), 'availability_requests');
  }

  async create(
    doc: Omit<
      AvailabilityRequestEntity,
      '_id' | 'v' | 'deletedAt' | 'createdAt' | 'updatedAt'
    >,
  ): Promise<AvailabilityRequestEntity> {
    return this.insert(doc.institutionId, doc);
  }

  override async findById(
    institutionId: string,
    id: string,
  ): Promise<AvailabilityRequestEntity | null> {
    return super.findById(institutionId, id);
  }

  async listByInstitution(institutionId: string): Promise<AvailabilityRequestEntity[]> {
    return this.col
      .find({ institutionId, deletedAt: null })
      .sort({ createdAt: -1 })
      .limit(100)
      .toArray();
  }

  async listByUser(
    institutionId: string,
    userId: string,
  ): Promise<AvailabilityRequestEntity[]> {
    return this.col
      .find({ institutionId, facultyUserId: userId, deletedAt: null })
      .sort({ createdAt: -1 })
      .limit(50)
      .toArray();
  }

  async updateDecision(
    institutionId: string,
    id: string,
    patch: Partial<AvailabilityRequestEntity>,
  ): Promise<void> {
    await this.col.updateOne(
      { institutionId, _id: id, deletedAt: null },
      { $set: { ...patch, updatedAt: new Date() } },
    );
  }

  async countPublishedImpact(
    institutionId: string,
    facultyResourceId: string,
    slots: readonly AvailabilitySlot[],
  ): Promise<{ count: number; summary: string }> {
    const slotSet = new Set(slots.map((s) => `${s.day}::${s.period}`));
    const published = await this.col.db
      .collection<{
        versionNumber?: number;
        cells?: Array<{ facultyId: string; day: string; period: number }>;
      }>('timetable_versions')
      .find({ institutionId, status: 'Published', deletedAt: null })
      .toArray();

    let count = 0;
    const versions: number[] = [];
    for (const v of published) {
      const hits = (v.cells ?? []).filter(
        (c) => c.facultyId === facultyResourceId && slotSet.has(`${c.day}::${c.period}`),
      ).length;
      if (hits > 0) {
        count += hits;
        if (v.versionNumber) versions.push(v.versionNumber);
      }
    }
    const summary =
      count > 0
        ? `Affects ${count} class${count === 1 ? '' : 'es'} in published ${versions.map((n) => `v${n}`).join(', ')}`
        : 'No published classes affected';
    return { count, summary };
  }

  async flagAffectedDrafts(
    institutionId: string,
    facultyResourceId: string,
    slots: readonly AvailabilitySlot[],
  ): Promise<string[]> {
    const slotSet = new Set(slots.map((s) => `${s.day}::${s.period}`));
    const draftsCol = this.col.db.collection<{
      _id: string;
      cells?: Array<{ facultyId: string; day: string; period: number }>;
    }>('timetable_versions');

    const drafts = await draftsCol
      .find({ institutionId, status: 'Draft', deletedAt: null })
      .toArray();

    const flagged: string[] = [];
    for (const d of drafts) {
      const hasHit = (d.cells ?? []).some(
        (c) => c.facultyId === facultyResourceId && slotSet.has(`${c.day}::${c.period}`),
      );
      if (hasHit) {
        flagged.push(d._id);
        await draftsCol.updateOne(
          { institutionId, _id: d._id },
          { $set: { availabilityFlaggedAt: new Date(), updatedAt: new Date() } },
        );
      }
    }
    return flagged;
  }
}
