import type { AccountStatus, NotificationPreferences, Role } from '@slotly/contracts';

export interface UserEntity {
  _id: string;
  email: string;
  fullName: string;
  passwordHash: string | null;
  googleId: string | null;
  emailVerifiedAt: Date | null;
  accountStatus: AccountStatus;
  platformRole: 'SUPER_ADMIN' | null;
  permVersion: number;
  twoFactor: {
    enabled: boolean;
    secret?: string;
  };
  locale: string;
  timezone: string;
  notificationPrefs: NotificationPreferences;
  emailVerificationTokenHash?: string | null;
  emailVerificationExpiresAt?: Date | null;
  lastVerificationSentAt?: Date | null;
  passwordResetTokenHash?: string | null;
  passwordResetExpiresAt?: Date | null;
  v: number;
  deletedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface SessionEntity {
  _id: string;
  userId: string;
  familyId: string;
  refreshTokenHash: string;
  institutionId: string | null;
  userAgent: string;
  ip: string;
  expiresAt: Date;
  absoluteExpiresAt?: Date;
  rememberMe?: boolean;
  revokedAt: Date | null;
  rotatedAt?: Date | null;
  replacedBySessionId?: string | null;
  createdAt: Date;
  lastSeenAt: Date;
}

export const DEFAULT_NOTIFICATION_PREFS: NotificationPreferences = {
  frequency: 'instant',
  events: {
    generationFinished: { inApp: true, email: true },
    generationFailed: { inApp: true, email: true },
    timetablePublished: { inApp: true, email: true },
    availabilityRequestUpdated: { inApp: true, email: true },
    invitationAccepted: { inApp: true, email: false },
    securityAlert: { inApp: true, email: true },
  },
};

export interface AuthPrincipal {
  userId: string;
  email: string;
  platformRole: 'SUPER_ADMIN' | null;
  institutionId: string | null;
  role: Role | null;
  permVersion: number;
  sessionId: string;
  accountStatus: AccountStatus;
  emailVerified: boolean;
  scope?: Record<string, unknown>;
}

export type OAuthIntent = 'login' | 'signup' | 'accept-invite' | 'link';

export interface IdentityEntity {
  _id: string;
  userId: string;
  provider: 'google';
  subject: string;
  email: string;
  createdAt: Date;
  lastLoginAt: Date;
}

export interface ExternalIdentity {
  provider: 'google';
  subject: string;
  email: string;
  emailVerified: boolean;
  name: string;
  pictureUrl?: string;
}

export interface OAuthStatePayload {
  state: string;
  nonce: string;
  codeVerifier: string;
  intent: OAuthIntent;
  invitationToken?: string;
  redirect: string;
  linkUserId?: string;
  createdAt: number;
}
