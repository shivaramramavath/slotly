import type { PeopleListQuery, Role } from '@slotly/contracts';
import type { Db } from 'mongodb';
import type { IClock } from '../../../../../shared/application/interfaces/clock.port.js';
import type { IIdGenerator } from '../../../../../shared/application/interfaces/id-generator.port.js';
import { SystemClock } from '../../../../../shared/common/utils/clock.adapter.js';
import { UlidGenerator } from '../../../../../shared/common/utils/id-generator.adapter.js';
import type { UserEntity } from '../../../../auth/index.js';
import type { InvitationEntity, MembershipEntity } from '../../../../tenancy/index.js';
import type { IPeopleRepository, PersonRecord } from '../../../application/interfaces/people.ports.js';

export class MongoPeopleRepository implements IPeopleRepository {
  constructor(
    private readonly db: Db,
    private readonly idGen: IIdGenerator = new UlidGenerator(),
    private readonly clock: IClock = new SystemClock(),
  ) {}

  async listPeople(institutionId: string, query: PeopleListQuery): Promise<PersonRecord[]> {
    const memberships = await this.db
      .collection<MembershipEntity>('memberships')
      .find({ institutionId, deletedAt: null })
      .toArray();

    const userIds = memberships.map((m) => m.userId);
    const users =
      userIds.length > 0
        ? await this.db
            .collection<UserEntity>('users')
            .find({ _id: { $in: userIds }, deletedAt: null })
            .toArray()
        : [];
    const userMap = new Map(users.map((u) => [u._id, u]));

    const invitations = await this.db
      .collection<InvitationEntity>('invitations')
      .find({ institutionId, status: { $ne: 'ACCEPTED' }, deletedAt: null })
      .toArray();

    const records: PersonRecord[] = [];

    for (const m of memberships) {
      const u = userMap.get(m.userId);
      if (!u) continue;
      records.push({
        id: m._id,
        kind: 'membership',
        userId: u._id,
        fullName: u.fullName,
        email: u.email,
        role: m.role,
        status: m.status,
        isOwner: m.isOwner,
        facultyProfileId: m.facultyProfileId,
        studentSectionId: m.studentSectionId,
        createdAt: m.createdAt.toISOString(),
      });
    }

    for (const inv of invitations) {
      records.push({
        id: inv._id,
        kind: 'invitation',
        fullName: inv.fullName ?? inv.email.split('@')[0] ?? inv.email,
        email: inv.email,
        role: inv.role,
        status:
          inv.status === 'PENDING'
            ? 'INVITED'
            : inv.status === 'ACCEPTED'
              ? 'ACTIVE'
              : inv.status,
        isOwner: false,
        createdAt: inv.createdAt.toISOString(),
      });
    }

    return records.filter((r) => {
      if (query.tab === 'designers' && r.role !== 'DESIGNER') return false;
      if (query.tab === 'faculty' && r.role !== 'FACULTY') return false;
      if (query.tab === 'students' && r.role !== 'STUDENT') return false;
      if (query.tab === 'viewers' && r.role !== 'VIEWER') return false;
      if (query.status && r.status !== query.status) return false;
      if (query.sectionId && r.studentSectionId !== query.sectionId) return false;
      if (query.search) {
        const s = query.search.toLowerCase();
        if (
          !r.fullName.toLowerCase().includes(s) &&
          !r.email.toLowerCase().includes(s) &&
          !r.id.toLowerCase().includes(s)
        ) {
          return false;
        }
      }
      return true;
    });
  }

  async countActiveDesigners(institutionId: string): Promise<number> {
    return this.db.collection<MembershipEntity>('memberships').countDocuments({
      institutionId,
      role: 'DESIGNER',
      status: 'ACTIVE',
      deletedAt: null,
    });
  }

  async findMembershipById(
    institutionId: string,
    membershipId: string,
  ): Promise<MembershipEntity | null> {
    return this.db.collection<MembershipEntity>('memberships').findOne({
      institutionId,
      _id: membershipId,
      deletedAt: null,
    });
  }

  async findInvitationById(
    institutionId: string,
    invitationId: string,
  ): Promise<InvitationEntity | null> {
    return this.db.collection<InvitationEntity>('invitations').findOne({
      institutionId,
      _id: invitationId,
      deletedAt: null,
    });
  }

  async createInvitation(
    institutionId: string,
    doc: Omit<
      InvitationEntity,
      '_id' | 'institutionId' | 'v' | 'deletedAt' | 'createdAt' | 'updatedAt'
    >,
  ): Promise<InvitationEntity> {
    const now = this.clock.now();
    const inv: InvitationEntity = {
      ...doc,
      _id: this.idGen.nextId(),
      institutionId,
      v: 1,
      deletedAt: null,
      createdAt: now,
      updatedAt: now,
    };
    await this.db.collection<InvitationEntity>('invitations').insertOne(inv);
    return inv;
  }

  async rotateInvitationToken(
    institutionId: string,
    invitationId: string,
    tokenHash: string,
    expiresAt: Date,
  ): Promise<InvitationEntity | null> {
    return this.db.collection<InvitationEntity>('invitations').findOneAndUpdate(
      { institutionId, _id: invitationId, deletedAt: null },
      {
        $set: {
          tokenHash,
          expiresAt,
          status: 'PENDING',
          deliveryError: null,
          updatedAt: this.clock.now(),
        },
        $inc: { v: 1 },
      },
      { returnDocument: 'after' },
    );
  }

  async revokeInvitation(institutionId: string, invitationId: string): Promise<boolean> {
    const now = this.clock.now();
    const res = await this.db.collection<InvitationEntity>('invitations').updateOne(
      { institutionId, _id: invitationId, status: 'PENDING', deletedAt: null },
      { $set: { status: 'REVOKED', revokedAt: now, updatedAt: now }, $inc: { v: 1 } },
    );
    return res.modifiedCount === 1;
  }

  async updateMembershipStatus(
    institutionId: string,
    membershipId: string,
    status: MembershipEntity['status'],
  ): Promise<boolean> {
    const res = await this.db.collection<MembershipEntity>('memberships').updateOne(
      { institutionId, _id: membershipId, deletedAt: null },
      { $set: { status, updatedAt: this.clock.now() }, $inc: { v: 1 } },
    );
    return res.modifiedCount === 1;
  }

  async updateMembershipRole(
    institutionId: string,
    membershipId: string,
    role: Exclude<Role, 'SUPER_ADMIN'>,
  ): Promise<boolean> {
    const res = await this.db.collection<MembershipEntity>('memberships').updateOne(
      { institutionId, _id: membershipId, deletedAt: null },
      { $set: { role, updatedAt: this.clock.now() }, $inc: { v: 1 } },
    );
    return res.modifiedCount === 1;
  }

  async softDeleteMembership(institutionId: string, membershipId: string): Promise<boolean> {
    const now = this.clock.now();
    const res = await this.db.collection<MembershipEntity>('memberships').updateOne(
      { institutionId, _id: membershipId, deletedAt: null },
      { $set: { deletedAt: now, status: 'INACTIVE', updatedAt: now }, $inc: { v: 1 } },
    );
    return res.modifiedCount === 1;
  }
}
