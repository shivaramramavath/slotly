import { describe, expect, it, vi } from 'vitest';
import { pollAndRelayOutboxOnce } from './outbox-relay.handler.js';

describe('outbox-relay.handler', () => {
  it('returns false when no pending outbox records exist', async () => {
    const db = {
      collection: () => ({
        findOneAndUpdate: vi.fn().mockResolvedValue(null),
      }),
    } as never;

    const relayed = await pollAndRelayOutboxOnce({
      db,
      emailQueue: { add: vi.fn() },
      defaultJobOptions: { attempts: 3 },
    });
    expect(relayed).toBe(false);
  });

  it('relays email.send outbox record with idempotent jobId and marks SENT', async () => {
    const insertOne = vi.fn().mockResolvedValue({ acknowledged: true });
    const updateOne = vi.fn().mockResolvedValue({ modifiedCount: 1 });
    const findOneAndUpdate = vi.fn().mockResolvedValue({
      _id: 'out_1',
      institutionId: 'inst_1',
      topic: 'email.send',
      payload: { to: 'a@b.com', templateKey: 'invite', params: { token: 't1' } },
    });

    const db = {
      collection: (name: string) => {
        if (name === 'outbox') return { findOneAndUpdate, updateOne };
        return { insertOne };
      },
    } as never;

    const add = vi.fn().mockResolvedValue({ id: 'email:1' });
    const relayed = await pollAndRelayOutboxOnce({
      db,
      emailQueue: { add },
      defaultJobOptions: { attempts: 3 },
    });

    expect(relayed).toBe(true);
    expect(insertOne).toHaveBeenCalledTimes(1);
    expect(add).toHaveBeenCalledWith(
      'send-template',
      expect.objectContaining({ to: 'a@b.com', templateKey: 'invite' }),
      expect.objectContaining({ jobId: expect.stringMatching(/^email_/) }),
    );
    expect(updateOne).toHaveBeenCalledWith(
      { _id: 'out_1' },
      expect.objectContaining({ $set: expect.objectContaining({ status: 'SENT' }) }),
    );
  });
});
