import type { Db } from 'mongodb';
import type { IClock } from '../../../../../shared/application/interfaces/clock.port.js';
import type { IIdGenerator } from '../../../../../shared/application/interfaces/id-generator.port.js';
import { SystemClock } from '../../../../../shared/common/utils/clock.adapter.js';
import { UlidGenerator } from '../../../../../shared/common/utils/id-generator.adapter.js';
import {
  BaseRepository,
  PlatformRepository,
} from '../../../../../infrastructure/database/mongodb/base.repository.js';
import type {
  InstitutionEntity,
  InvitationEntity,
  MembershipEntity,
} from '../../../domain/entities.js';

export class InstitutionRepository extends PlatformRepository<InstitutionEntity> {
  constructor(db: Db, idGen: IIdGenerator = new UlidGenerator(), clock: IClock = new SystemClock()) {
    super(db, 'institutions', idGen, clock);
  }

  async createWithOwnerMembership(
    doc: Omit<InstitutionEntity, '_id' | 'v' | 'deletedAt' | 'createdAt' | 'updatedAt'>,
    ownerUserId: string,
  ): Promise<InstitutionEntity> {
    const inst = await this.insert(doc);
    const now = this.clock.now();
    await this.col.db.collection('memberships').insertOne({
      _id: this.idGen.nextId(),
      institutionId: inst._id,
      userId: ownerUserId,
      role: 'DESIGNER',
      status: 'ACTIVE',
      isOwner: true,
      v: 1,
      deletedAt: null,
      createdAt: now,
      updatedAt: now,
    } as never);
    return inst;
  }

  async findByShortCode(
    shortCode: string,
    excludeInstitutionId?: string,
  ): Promise<InstitutionEntity | null> {
    const normalized = shortCode.trim().toUpperCase();
    const filter: Record<string, unknown> = {
      shortCode: normalized,
      deletedAt: null,
    };
    if (excludeInstitutionId) {
      filter['_id'] = { $ne: excludeInstitutionId };
    }
    return (await this.col.findOne(filter)) as InstitutionEntity | null;
  }

  async findManyByIds(ids: string[]): Promise<InstitutionEntity[]> {
    if (ids.length === 0) return [];
    return (await this.col.find({ _id: { $in: ids }, deletedAt: null }).toArray()) as InstitutionEntity[];
  }

  async updateStatus(
    id: string,
    status: InstitutionEntity['status'],
    suspendedAt: Date | null = null,
  ): Promise<void> {
    await this.col.updateOne(
      { _id: id },
      { $set: { status, suspendedAt, updatedAt: this.clock.now() }, $inc: { v: 1 } },
    );
  }

  async updateFields(id: string, patch: Partial<InstitutionEntity>): Promise<void> {
    await this.col.updateOne(
      { _id: id },
      { $set: { ...patch, updatedAt: this.clock.now() }, $inc: { v: 1 } },
    );
  }

  async updateFieldsWithVersion(
    id: string,
    expectedVersion: number,
    patch: Partial<InstitutionEntity>,
  ): Promise<boolean> {
    const res = await this.col.updateOne(
      { _id: id, v: expectedVersion, deletedAt: null },
      { $set: { ...patch, updatedAt: this.clock.now() }, $inc: { v: 1 } },
    );
    return res.modifiedCount === 1;
  }

  async findMembershipsByInstitution(institutionId: string) {
    return this.col.db
      .collection<MembershipEntity>('memberships')
      .find({ institutionId, deletedAt: null })
      .toArray();
  }
}

export class MembershipRepository extends BaseRepository<MembershipEntity> {
  constructor(db: Db, idGen: IIdGenerator = new UlidGenerator(), clock: IClock = new SystemClock()) {
    super(db, 'memberships', idGen, clock);
  }

  async findByUserAcrossInstitutions(userId: string): Promise<MembershipEntity[]> {
    return (await this.col.find({ userId, deletedAt: null }).toArray()) as MembershipEntity[];
  }

  async findByUserAndInstitution(
    institutionId: string,
    userId: string,
  ): Promise<MembershipEntity | null> {
    return (await this.col.findOne({
      institutionId,
      userId,
      deletedAt: null,
    })) as MembershipEntity | null;
  }

  async updateStatus(
    institutionId: string,
    membershipId: string,
    status: MembershipEntity['status'],
  ): Promise<void> {
    await this.col.updateOne(
      { institutionId, _id: membershipId },
      { $set: { status, updatedAt: this.clock.now() }, $inc: { v: 1 } },
    );
  }
}

export class InvitationRepository extends BaseRepository<InvitationEntity> {
  constructor(db: Db, idGen: IIdGenerator = new UlidGenerator(), clock: IClock = new SystemClock()) {
    super(db, 'invitations', idGen, clock);
  }

  async findByTokenHashPlatform(tokenHash: string): Promise<InvitationEntity | null> {
    return (await this.col.findOne({ tokenHash, deletedAt: null })) as InvitationEntity | null;
  }

  async findByIdPlatform(id: string): Promise<InvitationEntity | null> {
    return (await this.col.findOne({ _id: id, deletedAt: null })) as InvitationEntity | null;
  }

  async markAccepted(
    institutionId: string,
    id: string,
    now: Date,
  ): Promise<boolean> {
    const res = await this.col.updateOne(
      { institutionId, _id: id, status: 'PENDING', deletedAt: null },
      { $set: { status: 'ACCEPTED', acceptedAt: now, updatedAt: now }, $inc: { v: 1 } },
    );
    return res.modifiedCount === 1;
  }

  async markDeliveryFailed(id: string, error: string): Promise<void> {
    await this.col.updateOne(
      { _id: id, status: 'PENDING' },
      {
        $set: {
          status: 'DELIVERY_FAILED',
          deliveryError: error,
          updatedAt: this.clock.now(),
        },
        $inc: { v: 1 },
      },
    );
  }

  async expirePending(now: Date): Promise<number> {
    const res = await this.col.updateMany(
      { status: 'PENDING', expiresAt: { $lte: now }, deletedAt: null },
      { $set: { status: 'EXPIRED', updatedAt: now }, $inc: { v: 1 } },
    );
    return res.modifiedCount;
  }

  async findNeedingReminder(now: Date, cutoff: Date): Promise<InvitationEntity[]> {
    return (await this.col
      .find({
        status: 'PENDING',
        expiresAt: { $gt: now, $lte: cutoff },
        deletedAt: null,
      })
      .toArray()) as InvitationEntity[];
  }
}
