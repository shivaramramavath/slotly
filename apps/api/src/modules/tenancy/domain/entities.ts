import type { Role, SetupProgress } from '@slotly/contracts';
import type { BaseEntity, PlatformEntity } from '../../../shared/application/interfaces/repository.port.js';

export type InstitutionType =
  | 'University'
  | 'College'
  | 'School'
  | 'Coaching Centre'
  | 'Sections Only'
  | 'Custom';

export interface InstitutionEntity extends PlatformEntity {
  name: string;
  shortCode: string;
  type: InstitutionType;
  ownerUserId: string;
  status: 'ACTIVE' | 'SUSPENDED' | 'DEACTIVATED';
  suspendedAt?: Date | null;
  deleteGraceUntil?: Date | null;
  academicYearStartMonth?: string;
  address?: string;
  city?: string;
  state?: string;
  postalCode?: string;
  country?: string;
  contactEmail?: string;
  contactPhone?: string;
  website?: string;
  setupProgress?: SetupProgress;
  timezone: string;
}

export type MembershipState = 'INVITED' | 'ACTIVE' | 'SUSPENDED' | 'INACTIVE';

export interface MembershipEntity extends BaseEntity {
  userId: string;
  role: Exclude<Role, 'SUPER_ADMIN'>;
  status: MembershipState;
  isOwner: boolean;
  scope?: Record<string, unknown>;
  facultyProfileId?: string | null;
  studentSectionId?: string | null;
}

export type InvitationState =
  | 'PENDING'
  | 'ACCEPTED'
  | 'EXPIRED'
  | 'REVOKED'
  | 'DELIVERY_FAILED';

export interface InvitationEntity extends BaseEntity {
  email: string;
  fullName?: string;
  role: Exclude<Role, 'SUPER_ADMIN'>;
  tokenHash: string;
  invitedByUserId: string;
  invitedByName: string;
  status: InvitationState;
  expiresAt: Date;
  acceptedAt?: Date | null;
  revokedAt?: Date | null;
  deliveryError?: string | null;
}
