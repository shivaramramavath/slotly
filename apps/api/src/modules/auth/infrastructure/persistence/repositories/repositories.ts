import type { Collection, Db } from 'mongodb';
import type { IClock } from '../../../../../shared/application/interfaces/clock.port.js';
import type { IIdGenerator } from '../../../../../shared/application/interfaces/id-generator.port.js';
import { SystemClock } from '../../../../../shared/common/utils/clock.adapter.js';
import { UlidGenerator } from '../../../../../shared/common/utils/id-generator.adapter.js';
import { PlatformRepository } from '../../../../../infrastructure/database/mongodb/base.repository.js';
import type { SessionEntity, UserEntity } from '../../../domain/entities.js';

export class UserRepository extends PlatformRepository<UserEntity> {
  constructor(db: Db, idGen: IIdGenerator = new UlidGenerator(), clock: IClock = new SystemClock()) {
    super(db, 'users', idGen, clock);
  }

  async findByEmail(email: string): Promise<UserEntity | null> {
    return this.col.findOne({ email: email.toLowerCase(), deletedAt: null });
  }

  async findByGoogleId(googleId: string): Promise<UserEntity | null> {
    return this.col.findOne({ googleId, deletedAt: null });
  }

  async findByVerificationTokenHash(tokenHash: string): Promise<UserEntity | null> {
    return this.col.findOne({ emailVerificationTokenHash: tokenHash, deletedAt: null });
  }

  async findByResetTokenHash(tokenHash: string): Promise<UserEntity | null> {
    return this.col.findOne({ passwordResetTokenHash: tokenHash, deletedAt: null });
  }

  async updateFields(id: string, patch: Partial<UserEntity>): Promise<void> {
    await this.col.updateOne(
      { _id: id },
      { $set: { ...patch, updatedAt: this.clock.now() }, $inc: { v: 1 } },
    );
  }

  async bumpPermVersion(id: string): Promise<number> {
    const res = await this.col.findOneAndUpdate(
      { _id: id },
      { $inc: { permVersion: 1, v: 1 }, $set: { updatedAt: this.clock.now() } },
      { returnDocument: 'after' },
    );
    return res?.permVersion ?? 1;
  }
}

export class SessionRepository {
  private readonly col: Collection<SessionEntity>;

  constructor(db: Db) {
    this.col = db.collection<SessionEntity>('sessions');
  }

  async create(session: SessionEntity): Promise<SessionEntity> {
    await this.col.insertOne(session);
    return session;
  }

  async findById(id: string): Promise<SessionEntity | null> {
    return this.col.findOne({ _id: id });
  }

  async findByRefreshTokenHash(hash: string): Promise<SessionEntity | null> {
    return this.col.findOne({ refreshTokenHash: hash });
  }

  async listActiveByUser(userId: string): Promise<SessionEntity[]> {
    return this.col
      .find({ userId, revokedAt: null, expiresAt: { $gt: new Date() } })
      .sort({ lastSeenAt: -1 })
      .toArray();
  }

  async markRotated(id: string, replacedBySessionId: string, now: Date): Promise<void> {
    await this.col.updateOne(
      { _id: id },
      { $set: { revokedAt: now, replacedBySessionId } },
    );
  }

  async updateInstitution(id: string, institutionId: string | null, now: Date): Promise<void> {
    await this.col.updateOne(
      { _id: id },
      { $set: { institutionId, lastSeenAt: now } },
    );
  }

  async revokeById(id: string, userId: string, now: Date): Promise<boolean> {
    const res = await this.col.updateOne(
      { _id: id, userId, revokedAt: null },
      { $set: { revokedAt: now } },
    );
    return res.modifiedCount === 1;
  }

  async revokeFamily(familyId: string, now: Date): Promise<void> {
    await this.col.updateMany(
      { familyId, revokedAt: null },
      { $set: { revokedAt: now } },
    );
  }

  async revokeAllForUser(userId: string, now: Date, exceptSessionId?: string): Promise<void> {
    await this.col.updateMany(
      {
        userId,
        revokedAt: null,
        ...(exceptSessionId ? { _id: { $ne: exceptSessionId } } : {}),
      },
      { $set: { revokedAt: now } },
    );
  }
}
