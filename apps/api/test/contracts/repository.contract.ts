import { describe, expect, it } from 'vitest';
import type { BaseEntity, ITenantRepository } from '../../src/shared/application/interfaces/repository.port.js';
import { TenantRequiredError } from '../../src/infrastructure/database/mongodb/base.repository.js';

export interface SampleTenantDoc extends BaseEntity {
  name: string;
  code: string;
}

export function runRepositoryContractTests(
  name: string,
  createRepo: () => Promise<ITenantRepository<SampleTenantDoc>>,
  cleanup?: () => Promise<void>,
): void {
  describe(`ITenantRepository contract (${name})`, () => {
    it('supports CRUD, optimistic locking, and soft delete', async () => {
      const repo = await createRepo();

      const created = await repo.insert('inst_A', { name: 'CS101', code: 'CS101' });
      expect(created.institutionId).toBe('inst_A');
      expect(created.v).toBe(1);
      expect(created.deletedAt).toBeNull();

      const found = await repo.findById('inst_A', created._id);
      expect(found?.name).toBe('CS101');

      const updated = await repo.updateWithVersion('inst_A', created._id, 1, {
        name: 'Algorithms',
      });
      expect(updated?.v).toBe(2);
      expect(updated?.name).toBe('Algorithms');

      const stale = await repo.updateWithVersion('inst_A', created._id, 1, {
        name: 'ShouldFail',
      });
      expect(stale).toBeNull();

      const deleted = await repo.softDelete('inst_A', created._id, 2);
      expect(deleted).toBe(true);
      expect(await repo.findById('inst_A', created._id)).toBeNull();
      expect(await repo.findById('inst_A', created._id, true)).not.toBeNull();

      await cleanup?.();
    });

    it('isolates tenants: wrong-tenant access returns nothing and missing tenant throws', async () => {
      const repo = await createRepo();

      const doc = await repo.insert('inst_A', { name: 'Dr. Rao', code: 'RAO' });

      expect(await repo.findById('inst_B', doc._id)).toBeNull();
      expect(await repo.findMany('inst_B')).toEqual([]);
      expect(
        await repo.updateWithVersion('inst_B', doc._id, 1, { name: 'Tampered' }),
      ).toBeNull();
      expect(await repo.softDelete('inst_B', doc._id, 1)).toBe(false);

      await expect(repo.findById('', doc._id)).rejects.toThrow(TenantRequiredError);
      await expect(repo.findMany('')).rejects.toThrow(TenantRequiredError);
      await expect(repo.insert('', { name: 'X', code: 'X' })).rejects.toThrow(
        TenantRequiredError,
      );
      await expect(
        repo.updateWithVersion('', doc._id, 1, { name: 'X' }),
      ).rejects.toThrow(TenantRequiredError);
      await expect(repo.softDelete('', doc._id, 1)).rejects.toThrow(TenantRequiredError);

      await cleanup?.();
    });
  });
}
