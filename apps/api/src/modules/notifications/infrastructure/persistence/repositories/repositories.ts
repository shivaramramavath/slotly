import type { Collection, Db } from 'mongodb';
import type { IClock } from '../../../../../shared/application/interfaces/clock.port.js';
import type { IIdGenerator } from '../../../../../shared/application/interfaces/id-generator.port.js';
import { SystemClock } from '../../../../../shared/common/utils/clock.adapter.js';
import { UlidGenerator } from '../../../../../shared/common/utils/id-generator.adapter.js';
import type { EmailDeliveryStatus, EmailLogEntity, SuppressionEntry } from '../../../domain/entities.js';

export class EmailLogRepository {
  private readonly col: Collection<EmailLogEntity>;

  constructor(
    db: Db,
    private readonly idGen: IIdGenerator = new UlidGenerator(),
    private readonly clock: IClock = new SystemClock(),
  ) {
    this.col = db.collection<EmailLogEntity>('email_log');
  }

  async createQueued(
    data: Omit<EmailLogEntity, '_id' | 'status' | 'createdAt' | 'updatedAt'>,
  ): Promise<EmailLogEntity> {
    const now = this.clock.now();
    const doc: EmailLogEntity = {
      ...data,
      _id: this.idGen.nextId(),
      status: 'queued',
      createdAt: now,
      updatedAt: now,
    };
    await this.col.insertOne(doc);
    return doc;
  }

  async findById(id: string): Promise<EmailLogEntity | null> {
    return this.col.findOne({ _id: id });
  }

  async markSent(id: string, providerMessageId: string): Promise<void> {
    await this.col.updateOne(
      { _id: id },
      {
        $set: {
          status: 'sent',
          providerMessageId,
          updatedAt: this.clock.now(),
        },
      },
    );
  }

  async markFailed(id: string, lastError: string): Promise<void> {
    await this.col.updateOne(
      { _id: id },
      { $set: { status: 'failed', lastError, updatedAt: this.clock.now() } },
    );
  }

  async updateFromWebhook(
    id: string,
    status: EmailDeliveryStatus,
    tsEvent: Date,
  ): Promise<void> {
    await this.col.updateOne(
      { _id: id },
      { $set: { status, tsEvent, updatedAt: this.clock.now() } },
    );
  }

  async findStuckQueued(olderThan: Date): Promise<EmailLogEntity[]> {
    return this.col.find({ status: 'queued', createdAt: { $lte: olderThan } }).toArray();
  }
}

export class SuppressionListRepository {
  private readonly col: Collection<SuppressionEntry>;

  constructor(
    db: Db,
    private readonly idGen: IIdGenerator = new UlidGenerator(),
    private readonly clock: IClock = new SystemClock(),
  ) {
    this.col = db.collection<SuppressionEntry>('suppression_list');
  }

  async add(email: string, reason: SuppressionEntry['reason']): Promise<void> {
    const normalized = email.toLowerCase();
    await this.col.updateOne(
      { email: normalized },
      {
        $setOnInsert: {
          _id: this.idGen.nextId(),
          email: normalized,
          reason,
          createdAt: this.clock.now(),
        },
      },
      { upsert: true },
    );
  }

  async isSuppressed(email: string): Promise<boolean> {
    const found = await this.col.findOne({ email: email.toLowerCase() });
    return found !== null;
  }
}
