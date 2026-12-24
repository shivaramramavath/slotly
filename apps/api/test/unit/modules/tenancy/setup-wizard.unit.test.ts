import { ConflictException, ForbiddenException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import type { AuthPrincipal } from '../auth/domain/entities.js';
import type { IInstitutionRepository } from '../auth/index.js';
import type { InstitutionEntity } from '../tenancy/domain/entities.js';
import { TenancyService } from '../../../../src/modules/tenancy/application/services/tenancy.service.js';

function makeService(inst: InstitutionEntity, otherWithCode: InstitutionEntity | null = null) {
  let stored = { ...inst };
  const institutions: Partial<IInstitutionRepository> = {
    findById: vi.fn(async (id: string) => (id === stored._id ? stored : null)),
    findByShortCode: vi.fn(async (code: string, excludeId?: string) => {
      if (otherWithCode && otherWithCode.shortCode === code && otherWithCode._id !== excludeId) {
        return otherWithCode;
      }
      return null;
    }),
    updateFields: vi.fn(async (_id: string, patch: Partial<InstitutionEntity>) => {
      stored = { ...stored, ...patch, v: stored.v + 1 };
    }),
    updateFieldsWithVersion: vi.fn(
      async (_id: string, expectedVersion: number, patch: Partial<InstitutionEntity>) => {
        if (stored.v !== expectedVersion) return false;
        stored = { ...stored, ...patch, v: stored.v + 1 };
        return true;
      },
    ),
  };

  const service = new TenancyService(
    institutions as IInstitutionRepository,
    {} as never,
    {} as never,
    { runInTransaction: vi.fn(async (fn) => fn()) } as never,
    { record: vi.fn(async () => undefined) } as never,
    {} as never,
    { now: () => new Date('2026-12-22T06:00:00.000Z') } as never,
    { createDraftProject: vi.fn() } as never,
    { getOrCreate: vi.fn(async () => ({ levels: [] })), updateStructure: vi.fn() } as never,
    {} as never,
  );

  return { service, getStored: () => stored };
}

const OWNER: AuthPrincipal = {
  userId: 'user_owner',
  email: 'owner@aditya.edu',
  platformRole: null,
  institutionId: 'inst_1',
  role: 'DESIGNER',
  permVersion: 1,
};

const NON_OWNER: AuthPrincipal = {
  ...OWNER,
  userId: 'user_other_designer',
};

const BASE_INST: InstitutionEntity = {
  _id: 'inst_1',
  name: 'Aditya Institute',
  shortCode: '',
  type: 'College',
  ownerUserId: 'user_owner',
  status: 'ACTIVE',
  timezone: 'Asia/Kolkata',
  v: 1,
  deletedAt: null,
  createdAt: new Date('2026-12-21T00:00:00.000Z'),
  updatedAt: new Date('2026-12-21T00:00:00.000Z'),
};

describe('TenancyService Setup Wizard', () => {
  it('loads legacy institution with suggested shortCode and default progress', async () => {
    const { service } = makeService(BASE_INST);
    const state = await service.getWizardState('inst_1', OWNER);
    expect(state.institution.shortCode).toBe('AI');
    expect(state.progress.profile).toBe('IN_PROGRESS');
    expect(state.version).toBe(1);
  });

  it('saves partial draft without completeness validation and resumes', async () => {
    const { service } = makeService(BASE_INST);
    const saved = await service.saveWizardDraft(OWNER, 'inst_1', {
      currentStep: 1,
      expectedVersion: 1,
      step1: { name: 'Aditya Tech', contactEmail: 'partial-not-validated' },
    });
    expect(saved.version).toBe(2);
    expect((saved.progress.draft?.['step1'] as Record<string, unknown>)['name']).toBe('Aditya Tech');

    const resumed = await service.getWizardState('inst_1', OWNER);
    expect((resumed.progress.draft?.['step1'] as Record<string, unknown>)['name']).toBe('Aditya Tech');
  });

  it('rejects stale revision with ConflictException', async () => {
    const { service } = makeService({ ...BASE_INST, v: 3 });
    await expect(
      service.saveWizardDraft(OWNER, 'inst_1', { expectedVersion: 1, currentStep: 1 }),
    ).rejects.toThrowError(ConflictException);
  });

  it('rejects duplicate shortCode with ConflictException', async () => {
    const other: InstitutionEntity = { ...BASE_INST, _id: 'inst_2', shortCode: 'AIT' };
    const { service } = makeService(BASE_INST, other);
    await expect(
      service.saveWizardStep1(OWNER, 'inst_1', {
        name: 'Aditya Institute',
        shortCode: 'ait',
        type: 'College',
        address: 'Kakinada',
        contactEmail: 'admin@aditya.edu',
        contactPhone: '9876543210',
      }),
    ).rejects.toThrowError(ConflictException);
  });

  it('blocks non-owner Designer from wizard endpoints', async () => {
    const { service } = makeService(BASE_INST);
    await expect(service.getWizardState('inst_1', NON_OWNER)).rejects.toThrowError(
      ForbiddenException,
    );
  });
});
