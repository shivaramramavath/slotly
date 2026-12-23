import { describe, expect, it } from 'vitest';
import type { IJobQueue } from '../../src/shared/application/interfaces/job-queue.port.js';

export function runJobQueueContractTests(
  name: string,
  createQueue: () => Promise<IJobQueue>,
  cleanup?: () => Promise<void>,
): void {
  describe(`IJobQueue contract (${name})`, () => {
    it('processes enqueued jobs and moves exhausted jobs to DLQ', async () => {
      const queue = await createQueue();
      const processed: string[] = [];

      queue.registerProcessor<{ ok: boolean; label: string }>(
        'contract-test-q',
        async (job) => {
          if (!job.data.ok) {
            throw new Error('forced failure');
          }
          processed.push(job.data.label);
        },
      );

      await queue.enqueue('contract-test-q', 'good', { ok: true, label: 'job-1' }, { attempts: 2 });
      await queue.enqueue(
        'contract-test-q',
        'bad',
        { ok: false, label: 'job-2' },
        { attempts: 2, backoffMs: 50 },
      );

      const deadline = Date.now() + 5000;
      while (Date.now() < deadline) {
        const dlq = await queue.getDeadLetterJobs('contract-test-q');
        if (processed.includes('job-1') && dlq.length >= 1) {
          break;
        }
        await new Promise((r) => setTimeout(r, 100));
      }

      expect(processed).toContain('job-1');
      const dlq = await queue.getDeadLetterJobs('contract-test-q');
      expect(dlq.length).toBeGreaterThanOrEqual(1);

      await cleanup?.();
    });
  });
}
