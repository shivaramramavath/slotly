import type {
  InstitutionEntity,
  InvitationEntity,
  MembershipEntity,
} from '../../../tenancy/domain/entities.js';
import type {
  ExternalIdentity,
  IdentityEntity,
  SessionEntity,
  UserEntity,
} from '../../domain/entities.js';

export const AUTH_TOKENS = {
  USER_REPO: Symbol('USER_REPO'),
  SESSION_REPO: Symbol('SESSION_REPO'),
  INSTITUTION_REPO: Symbol('INSTITUTION_REPO'),
  MEMBERSHIP_REPO: Symbol('MEMBERSHIP_REPO'),
  INVITATION_REPO: Symbol('INVITATION_REPO'),
  IDENTITY_REPO: Symbol('IDENTITY_REPO'),
  IDENTITY_PROVIDER: Symbol('IDENTITY_PROVIDER'),
  RATE_LIMITER: Symbol('RATE_LIMITER'),
  REVOCATION: Symbol('REVOCATION'),
} as const;

export interface IUserRepository {
  findById(id: string): Promise<UserEntity | null>;
  findByEmail(email: string): Promise<UserEntity | null>;
  findByVerificationTokenHash(tokenHash: string): Promise<UserEntity | null>;
  findByResetTokenHash(tokenHash: string): Promise<UserEntity | null>;
  insert(
    doc: Omit<UserEntity, '_id' | 'v' | 'deletedAt' | 'createdAt' | 'updatedAt'>,
  ): Promise<UserEntity>;
  updateFields(id: string, patch: Partial<UserEntity>): Promise<void>;
}

export interface ISessionRepository {
  create(session: SessionEntity): Promise<SessionEntity>;
  findById(id: string): Promise<SessionEntity | null>;
  findByRefreshTokenHash(hash: string): Promise<SessionEntity | null>;
  listActiveByUser(userId: string): Promise<SessionEntity[]>;
  markRotated(id: string, replacedBySessionId: string, now: Date): Promise<void>;
  revokeById(id: string, userId: string, now: Date): Promise<boolean>;
  revokeFamily(familyId: string, now: Date): Promise<void>;
  revokeAllForUser(userId: string, now: Date, exceptSessionId?: string): Promise<void>;
}

export interface IInstitutionRepository {
  findById(id: string, includeDeleted?: boolean): Promise<InstitutionEntity | null>;
  findByShortCode(shortCode: string, excludeInstitutionId?: string): Promise<InstitutionEntity | null>;
  findManyByIds(ids: string[]): Promise<InstitutionEntity[]>;
  insert(
    doc: Omit<InstitutionEntity, '_id' | 'v' | 'deletedAt' | 'createdAt' | 'updatedAt'>,
  ): Promise<InstitutionEntity>;
  createWithOwnerMembership(
    doc: Omit<InstitutionEntity, '_id' | 'v' | 'deletedAt' | 'createdAt' | 'updatedAt'>,
    ownerUserId: string,
  ): Promise<InstitutionEntity>;
  updateFields(id: string, patch: Partial<InstitutionEntity>): Promise<void>;
  updateFieldsWithVersion(
    id: string,
    expectedVersion: number,
    patch: Partial<InstitutionEntity>,
  ): Promise<boolean>;
  findMembershipsByInstitution(institutionId: string): Promise<MembershipEntity[]>;
}

export interface IMembershipRepository {
  findByUserAcrossInstitutions(userId: string): Promise<MembershipEntity[]>;
  findByUserAndInstitution(
    institutionId: string,
    userId: string,
  ): Promise<MembershipEntity | null>;
  insert(
    institutionId: string,
    doc: Omit<
      MembershipEntity,
      '_id' | 'institutionId' | 'v' | 'deletedAt' | 'createdAt' | 'updatedAt'
    >,
  ): Promise<MembershipEntity>;
  updateStatus(
    institutionId: string,
    membershipId: string,
    status: MembershipEntity['status'],
  ): Promise<void>;
}

export interface IInvitationRepository {
  findByTokenHashPlatform(tokenHash: string): Promise<InvitationEntity | null>;
  markAccepted(institutionId: string, id: string, now: Date): Promise<boolean>;
}

export interface IRateLimiter {
  consumeLoginAttempt(ip: string, email: string): Promise<{ allowed: boolean }>;
  resetAccountAttempts(email: string): Promise<void>;
}

export interface ILiveRevocation {
  revokeUserAccess(userId: string, reason: string): Promise<void>;
}

export interface IIdentityRepository {
  findByProviderSubject(provider: 'google', subject: string): Promise<IdentityEntity | null>;
  findByUserIdAndProvider(userId: string, provider: 'google'): Promise<IdentityEntity | null>;
  insert(doc: Omit<IdentityEntity, '_id'>): Promise<IdentityEntity>;
  touchLastLogin(id: string, now: Date): Promise<void>;
  deleteByUserAndProvider(userId: string, provider: 'google'): Promise<boolean>;
}

export interface IIdentityProvider {
  isConfigured(): boolean;
  buildAuthorizationUrl(params: {
    state: string;
    nonce: string;
    codeChallenge: string;
  }): string;
  exchangeCodeAndVerifyIdToken(params: {
    code: string;
    codeVerifier: string;
    expectedNonce: string;
  }): Promise<ExternalIdentity>;
}
