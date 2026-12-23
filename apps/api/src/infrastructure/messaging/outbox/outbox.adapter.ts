import type { Collection, Db } from 'mongodb';
import type { IClock } from '../../../shared/application/interfaces/clock.port.js';
import type { IIdGenerator } from '../../../shared/application/interfaces/id-generator.port.js';
import type { IOutbox, OutboxMessage } from '../../../shared/application/interfaces/outbox.port.js';
import { SystemClock } from '../../../shared/common/utils/clock.adapter.js';
import { UlidGenerator } from '../../../shared/common/utils/id-generator.adapter.js';

interface OutboxDoc extends Omit<OutboxMessage, 'id'> {
  _id: string;
}

export class MongoOutbox implements IOutbox {
  private readonly col: Collection<OutboxDoc>;

  constructor(
    db: Db,
    private readonly idGen: IIdGenerator = new UlidGenerator(),
    private readonly clock: IClock = new SystemClock(),
  ) {
    this.col = db.collection<OutboxDoc>('outbox');
  }

  async enqueue(
    topic: string,
    payload: Record<string, unknown>,
    institutionId: string | null = null,
  ): Promise<OutboxMessage> {
    const id = this.idGen.nextId();
    const now = this.clock.now();
    const doc: OutboxDoc = {
      _id: id,
      institutionId,
      topic,
      payload,
      status: 'PENDING',
      attempts: 0,
      nextAttemptAt: now,
      createdAt: now,
    };
    await this.col.insertOne(doc);
    return { id, ...doc };
  }

  async claimBatch(limit: number): Promise<OutboxMessage[]> {
    const now = this.clock.now();
    const claimed: OutboxMessage[] = [];
    for (let i = 0; i < limit; i += 1) {
      const doc = await this.col.findOneAndUpdate(
        { status: 'PENDING', nextAttemptAt: { $lte: now } },
        { $set: { status: 'PROCESSING' }, $inc: { attempts: 1 } },
        { sort: { nextAttemptAt: 1 }, returnDocument: 'after' },
      );
      if (!doc) break;
      const { _id, ...rest } = doc;
      claimed.push({ id: _id, ...rest });
    }
    return claimed;
  }

  async markSent(id: string): Promise<void> {
    await this.col.updateOne(
      { _id: id },
      { $set: { status: 'SENT', sentAt: this.clock.now() } },
    );
  }

  async markFailed(id: string, error: string, nextAttemptAt: Date): Promise<void> {
    await this.col.updateOne(
      { _id: id },
      { $set: { status: 'PENDING', lastError: error, nextAttemptAt } },
    );
  }
}
