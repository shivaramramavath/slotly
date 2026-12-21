import type { PeopleListQuery, Role } from '@slotly/contracts';
import type { InvitationEntity, MembershipEntity } from '../../tenancy/domain/entities.js';

export const PEOPLE_TOKENS = {
  PEOPLE_REPO: Symbol('PEOPLE_REPO'),
} as const;

export interface PersonRecord {
  id: string;
  kind: 'membership' | 'invitation';
  userId?: string;
  fullName: string;
  email: string;
  role: Exclude<Role, 'SUPER_ADMIN'>;
  status: 'ACTIVE' | 'INVITED' | 'EXPIRED' | 'SUSPENDED' | 'INACTIVE' | 'REVOKED' | 'DELIVERY_FAILED';
  isOwner: boolean;
  facultyProfileId?: string | null;
  studentSectionId?: string | null;
  createdAt: string;
}

export interface IPeopleRepository {
  listPeople(institutionId: string, query: PeopleListQuery): Promise<PersonRecord[]>;
  countActiveDesigners(institutionId: string): Promise<number>;
  findMembershipById(institutionId: string, membershipId: string): Promise<MembershipEntity | null>;
  findInvitationById(institutionId: string, invitationId: string): Promise<InvitationEntity | null>;
  createInvitation(
    institutionId: string,
    doc: Omit<
      InvitationEntity,
      '_id' | 'institutionId' | 'v' | 'deletedAt' | 'createdAt' | 'updatedAt'
    >,
  ): Promise<InvitationEntity>;
  rotateInvitationToken(
    institutionId: string,
    invitationId: string,
    tokenHash: string,
    expiresAt: Date,
  ): Promise<InvitationEntity | null>;
  revokeInvitation(institutionId: string, invitationId: string): Promise<boolean>;
  updateMembershipStatus(
    institutionId: string,
    membershipId: string,
    status: MembershipEntity['status'],
  ): Promise<boolean>;
  updateMembershipRole(
    institutionId: string,
    membershipId: string,
    role: Exclude<Role, 'SUPER_ADMIN'>,
  ): Promise<boolean>;
  softDeleteMembership(institutionId: string, membershipId: string): Promise<boolean>;
}
