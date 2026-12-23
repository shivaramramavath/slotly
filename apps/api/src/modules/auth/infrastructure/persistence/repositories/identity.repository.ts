import type { Db } from 'mongodb';
import { ulid } from 'ulid';
import type { IdentityEntity } from '../../../domain/entities.js';
import type { IIdentityRepository } from '../../../application/interfaces/auth.ports.js';

// Platform-scoped identity repository (keyed by provider+subject and userId)
export class IdentityRepository implements IIdentityRepository {
  constructor(private readonly db: Db) {}

  private col() {
    return this.db.collection<IdentityEntity>('identities');
  }

  findByProviderSubject(provider: 'google', subject: string): Promise<IdentityEntity | null> {
    return this.col().findOne({ provider, subject });
  }

  findByUserIdAndProvider(userId: string, provider: 'google'): Promise<IdentityEntity | null> {
    return this.col().findOne({ userId, provider });
  }

  async insert(doc: Omit<IdentityEntity, '_id'>): Promise<IdentityEntity> {
    const full: IdentityEntity = { _id: ulid(), ...doc };
    await this.col().insertOne(full);
    return full;
  }

  async touchLastLogin(id: string, now: Date): Promise<void> {
    await this.col().updateOne({ _id: id }, { $set: { lastLoginAt: now } });
  }

  async deleteByUserAndProvider(userId: string, provider: 'google'): Promise<boolean> {
    const res = await this.col().deleteOne({ userId, provider });
    return res.deletedCount > 0;
  }
}
