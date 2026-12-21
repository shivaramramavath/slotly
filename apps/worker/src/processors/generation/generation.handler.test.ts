import { describe, expect, it, vi } from 'vitest';
import { PermanentJobError } from '../../common/errors.js';
import { handleGenerationJob } from './generation.handler.js';

describe('generation.handler', () => {
  it('throws PermanentJobError when project/snapshot/blueprint context is missing', async () => {
    const db = {
      collection: (name: string) => ({
        findOne: vi
          .fn()
          .mockResolvedValue(
            name === 'generation_runs' ? { _id: 'run_1', resourceSnapshotVersion: 1 } : null,
          ),
      }),
    } as never;

    await expect(
      handleGenerationJob({
        db,
        pubRedis: { publish: vi.fn(), get: vi.fn().mockResolvedValue(null) },
        solverUrl: 'http://localhost:8000',
        redisUrl: 'redis://localhost:6379',
        payload: { institutionId: 'inst_1', projectId: 'proj_1', runId: 'run_1' },
      }),
    ).rejects.toBeInstanceOf(PermanentJobError);
  });

  it('stops cooperatively when Redis cancel flag is set', async () => {
    const updateOne = vi.fn().mockResolvedValue({ modifiedCount: 1 });
    const publish = vi.fn().mockResolvedValue(1);
    const db = {
      collection: (name: string) => ({
        findOne: vi.fn().mockResolvedValue(
          name === 'generation_runs'
            ? { _id: 'run_1', resourceSnapshotVersion: 1, snapshotHash: 'h1' }
            : name === 'projects'
              ? { _id: 'proj_1', blueprintId: 'bp_1' }
              : name === 'project_snapshots'
                ? { resources: { faculty: [], subjects: [], rooms: [] } }
                : { state: { sections: [], subjects: [] } },
        ),
        updateOne,
      }),
    } as never;

    const res = await handleGenerationJob({
      db,
      pubRedis: { publish, get: vi.fn().mockResolvedValue('1') },
      solverUrl: 'http://localhost:8000',
      redisUrl: 'redis://localhost:6379',
      payload: { institutionId: 'inst_1', projectId: 'proj_1', runId: 'run_1' },
    });

    expect(res.status).toBe('Cancelled');
    expect(updateOne).toHaveBeenCalledWith(
      { _id: 'run_1', institutionId: 'inst_1' },
      expect.objectContaining({ $set: expect.objectContaining({ status: 'Cancelled' }) }),
    );
  });
});
