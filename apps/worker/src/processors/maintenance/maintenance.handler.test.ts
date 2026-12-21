import { describe, expect, it, vi } from 'vitest';
import pino from 'pino';
import { handleMaintenanceJob } from './maintenance.handler.js';

describe('maintenance.handler', () => {
  const logger = pino({ level: 'silent' });

  it('expires pending invitations past expiresAt', async () => {
    const updateMany = vi.fn().mockResolvedValue({ modifiedCount: 2 });
    const db = { collection: () => ({ updateMany }) } as never;

    await handleMaintenanceJob({ db, jobName: 'expire-and-remind-invitations', logger });
    expect(updateMany).toHaveBeenCalledWith(
      expect.objectContaining({ status: 'PENDING', deletedAt: null }),
      expect.objectContaining({ $set: expect.objectContaining({ status: 'EXPIRED' }) }),
    );
  });

  it('purges deactivated institutions past grace period', async () => {
    const deleteMany = vi.fn().mockResolvedValue({ deletedCount: 1 });
    const deleteOne = vi.fn().mockResolvedValue({ deletedCount: 1 });
    const db = {
      collection: (name: string) =>
        name === 'institutions'
          ? {
              find: () => ({ toArray: vi.fn().mockResolvedValue([{ _id: 'inst_old' }]) }),
              deleteOne,
            }
          : { deleteMany },
    } as never;

    await handleMaintenanceJob({ db, jobName: 'purge-expired-institutions', logger });
    expect(deleteMany).toHaveBeenCalledWith({ institutionId: 'inst_old' });
    expect(deleteOne).toHaveBeenCalledWith({ _id: 'inst_old' });
  });
});
