import { describe, expect, it } from 'vitest';
import type { IOutbox } from '../../src/shared/application/interfaces/outbox.port.js';

export function runOutboxContractTests(
  name: string,
  createOutbox: () => Promise<IOutbox>,
  cleanup?: () => Promise<void>,
): void {
  describe(`IOutbox contract (${name})`, () => {
    it('enqueues, claims batch, marks sent, and handles retry on failure', async () => {
      const outbox = await createOutbox();

      const m1 = await outbox.enqueue('email.send', { to: 'a@b.com' }, 'inst_1');
      const m2 = await outbox.enqueue('email.send', { to: 'c@d.com' }, 'inst_1');

      const claimed = await outbox.claimBatch(10);
      expect(claimed.map((c) => c.id).sort()).toEqual([m1.id, m2.id].sort());

      await outbox.markSent(m1.id);
      await outbox.markFailed(m2.id, 'SMTP timeout', new Date(0));

      const reclaimed = await outbox.claimBatch(10);
      expect(reclaimed).toHaveLength(1);
      expect(reclaimed[0]?.id).toBe(m2.id);
      expect(reclaimed[0]?.attempts).toBe(2);

      await cleanup?.();
    });
  });
}
