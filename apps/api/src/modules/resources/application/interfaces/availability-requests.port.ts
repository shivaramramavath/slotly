import type { BaseEntity } from '../../../../shared/application/interfaces/repository.port.js';

export const AVAILABILITY_REQ_TOKENS = {
  REPO: Symbol('AVAILABILITY_REQUESTS_REPO'),
} as const;

export interface AvailabilitySlot {
  day: string;
  period: number;
}

export interface AvailabilityRequestEntity extends BaseEntity {
  facultyResourceId: string;
  facultyName: string;
  facultyUserId: string;
  unavailableCells: AvailabilitySlot[];
  reason: string;
  impactCount: number;
  impactSummary: string;
  flaggedDraftIds: string[];
  status: 'PENDING' | 'ACCEPTED' | 'DECLINED';
  decisionReason?: string;
  decidedBy?: string;
  decidedAt?: Date;
}

export interface IAvailabilityRequestsRepository {
  create(
    doc: Omit<
      AvailabilityRequestEntity,
      '_id' | 'v' | 'deletedAt' | 'createdAt' | 'updatedAt'
    >,
  ): Promise<AvailabilityRequestEntity>;
  findById(institutionId: string, id: string): Promise<AvailabilityRequestEntity | null>;
  listByInstitution(institutionId: string): Promise<AvailabilityRequestEntity[]>;
  listByUser(institutionId: string, userId: string): Promise<AvailabilityRequestEntity[]>;
  updateDecision(
    institutionId: string,
    id: string,
    patch: Partial<AvailabilityRequestEntity>,
  ): Promise<void>;
  countPublishedImpact(
    institutionId: string,
    facultyResourceId: string,
    slots: readonly AvailabilitySlot[],
  ): Promise<{ count: number; summary: string }>;
  flagAffectedDrafts(
    institutionId: string,
    facultyResourceId: string,
    slots: readonly AvailabilitySlot[],
  ): Promise<string[]>;
}
