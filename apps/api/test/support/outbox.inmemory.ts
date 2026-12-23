import type { IClock } from '../../src/shared/application/interfaces/clock.port.js';
import type { IIdGenerator } from '../../src/shared/application/interfaces/id-generator.port.js';
import type { IOutbox, OutboxMessage } from '../../src/shared/application/interfaces/outbox.port.js';
import { SystemClock } from '../../src/shared/common/utils/clock.adapter.js';
import { UlidGenerator } from '../../src/shared/common/utils/id-generator.adapter.js';

export class InMemoryOutbox implements IOutbox {
  private readonly store = new Map<string, OutboxMessage>();

  constructor(
    private readonly idGen: IIdGenerator = new UlidGenerator(),
    private readonly clock: IClock = new SystemClock(),
  ) {}

  async enqueue(
    topic: string,
    payload: Record<string, unknown>,
    institutionId: string | null = null,
  ): Promise<OutboxMessage> {
    const now = this.clock.now();
    const msg: OutboxMessage = {
      id: this.idGen.nextId(),
      institutionId,
      topic,
      payload,
      status: 'PENDING',
      attempts: 0,
      nextAttemptAt: now,
      createdAt: now,
    };
    this.store.set(msg.id, msg);
    return { ...msg };
  }

  async claimBatch(limit: number): Promise<OutboxMessage[]> {
    const now = this.clock.now();
    const claimed: OutboxMessage[] = [];
    for (const msg of this.store.values()) {
      if (claimed.length >= limit) break;
      if (msg.status === 'PENDING' && msg.nextAttemptAt <= now) {
        msg.status = 'PROCESSING';
        msg.attempts += 1;
        claimed.push({ ...msg });
      }
    }
    return claimed;
  }

  async markSent(id: string): Promise<void> {
    const msg = this.store.get(id);
    if (msg) {
      msg.status = 'SENT';
      msg.sentAt = this.clock.now();
    }
  }

  async markFailed(id: string, error: string, nextAttemptAt: Date): Promise<void> {
    const msg = this.store.get(id);
    if (msg) {
      msg.status = 'PENDING';
      msg.lastError = error;
      msg.nextAttemptAt = nextAttemptAt;
    }
  }
}
