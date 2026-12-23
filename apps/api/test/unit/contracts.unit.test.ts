import { describe, expect, it } from 'vitest';
import { ttlWithJitter } from '../../src/shared/application/interfaces/cache.port.js';
import { InMemoryAuditLog } from '../../test/support/audit-log.inmemory.js';
import { InMemoryCache } from '../../test/support/cache-inmemory.adapter.js';
import { FakeClock } from '../../test/support/clock.fake.js';
import { FakeEmailProvider } from '../../test/support/email-fake.adapter.js';
import { FakeIdGenerator } from '../../test/support/id-generator.fake.js';
import { InlineFakeJobQueue } from '../../test/support/job-queue-inmemory.adapter.js';
import { InMemoryOutbox } from '../../test/support/outbox.inmemory.js';
import { RecordingBroadcaster } from '../../src/infrastructure/websocket/realtime-broadcaster.adapter.js';
import { FakeUnitOfWork } from '../../test/support/unit-of-work.fake.js';
import { InMemoryTenantRepository } from '../../test/support/tenant-repo.inmemory.js';
import { runCacheContractTests } from '../contracts/cache.contract.js';
import { runJobQueueContractTests } from '../contracts/job-queue.contract.js';
import { runOutboxContractTests } from '../contracts/outbox.contract.js';
import {
  runRepositoryContractTests,
  type SampleTenantDoc,
} from '../contracts/repository.contract.js';

runCacheContractTests('InMemoryCache', async () => new InMemoryCache(new FakeClock()));

runRepositoryContractTests(
  'InMemoryTenantRepository',
  async () => new InMemoryTenantRepository<SampleTenantDoc>(new FakeIdGenerator()),
);

runOutboxContractTests(
  'InMemoryOutbox',
  async () => new InMemoryOutbox(new FakeIdGenerator(), new FakeClock()),
);

runJobQueueContractTests(
  'InlineFakeJobQueue',
  async () => new InlineFakeJobQueue(new FakeIdGenerator()),
);

describe('Auxiliary in-memory adapters', () => {
  it('ttlWithJitter stays within expected bounds', () => {
    for (let i = 0; i < 50; i += 1) {
      const val = ttlWithJitter(100, 0.15);
      expect(val).toBeGreaterThanOrEqual(85);
      expect(val).toBeLessThanOrEqual(115);
    }
  });

  it('FakeEmailProvider records sent messages', async () => {
    const email = new FakeEmailProvider(new FakeIdGenerator('msg'));
    const res = await email.send({
      to: 'rao@aditya.edu',
      subject: 'Welcome',
      html: '<p>Hello</p>',
    });
    expect(res.accepted).toBe(true);
    expect(email.listSent()).toHaveLength(1);
  });

  it('RecordingBroadcaster captures room and user events', async () => {
    const b = new RecordingBroadcaster();
    await b.emitToUser('u1', {
      channel: 'user',
      eventId: 'e1',
      institutionId: 'inst_1',
      timestamp: new Date().toISOString(),
      userId: 'u1',
      type: 'NOTIFICATION_CREATED',
      payload: {},
    });
    expect(b.events).toHaveLength(1);
    expect(b.events[0]?.target).toBe('user:u1');
  });

  it('InMemoryAuditLog and FakeUnitOfWork work together', async () => {
    const uow = new FakeUnitOfWork(new FakeIdGenerator('tx'));
    const audit = new InMemoryAuditLog(new FakeIdGenerator('aud'), new FakeClock());
    const entry = await uow.runInTransaction(async () =>
      audit.record({
        institutionId: 'inst_1',
        actorId: 'u1',
        actorRole: 'DESIGNER',
        action: 'PROJECT_CREATED',
        targetType: 'Project',
        targetId: 'proj_1',
      }),
    );
    expect(entry.id).toBe('aud_000001');
    expect(await audit.listByInstitution('inst_1')).toHaveLength(1);
  });
});
