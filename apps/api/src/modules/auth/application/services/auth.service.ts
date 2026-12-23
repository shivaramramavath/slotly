import { Inject, Injectable } from '@nestjs/common';
import type {
  AcceptInvitationRequest,
  ChangePasswordRequest,
  ForgotPasswordRequest,
  LoginRequest,
  NotificationPreferences,
  ResetPasswordRequest,
  SignUpRequest,
  UpdateProfileRequest,
} from '@slotly/contracts';
import type { AuthPrincipal } from '../../domain/entities.js';
import { AuthInvitationService } from '../use-cases/auth-invitation/auth-invitation.service.js';
import { AuthPasswordService } from '../use-cases/auth-password/auth-password.service.js';
import { AuthProfileService } from '../use-cases/auth-profile/auth-profile.service.js';
import { AuthRegistrationService } from '../use-cases/auth-registration/auth-registration.service.js';
import { AuthSessionService } from '../use-cases/auth-session/auth-session.service.js';
import type { AuthTokenBundle } from '../use-cases/auth-token/auth-token.service.js';

export type { AuthTokenBundle };

@Injectable()
export class AuthService {
  constructor(
    @Inject(AuthSessionService) private readonly sessions: AuthSessionService,
    @Inject(AuthRegistrationService) private readonly registration: AuthRegistrationService,
    @Inject(AuthInvitationService) private readonly invitations: AuthInvitationService,
    @Inject(AuthPasswordService) private readonly passwords: AuthPasswordService,
    @Inject(AuthProfileService) private readonly profile: AuthProfileService,
  ) {}

  signUp(dto: SignUpRequest, meta: { ip: string; userAgent: string; requestId?: string }) {
    return this.registration.signUp(dto, meta);
  }

  verifyEmail(rawToken: string) {
    return this.registration.verifyEmail(rawToken);
  }

  resendVerification(principal: AuthPrincipal) {
    return this.registration.resendVerification(principal);
  }

  changePendingEmail(principal: AuthPrincipal, newEmail: string) {
    return this.registration.changePendingEmail(principal, newEmail);
  }

  login(dto: LoginRequest, meta: { ip: string; userAgent: string }) {
    return this.passwords.login(dto, meta);
  }

  forgotPassword(dto: ForgotPasswordRequest) {
    return this.passwords.forgotPassword(dto);
  }

  resetPassword(dto: ResetPasswordRequest) {
    return this.passwords.resetPassword(dto);
  }

  changePassword(userId: string, dto: ChangePasswordRequest) {
    return this.passwords.changePassword(userId, dto);
  }

  refreshSession(rawRefreshToken: string, meta: { ip: string; userAgent: string }) {
    return this.sessions.refreshSession(rawRefreshToken, meta);
  }

  logout(sessionId: string, userId: string) {
    return this.sessions.logout(sessionId, userId);
  }

  listSessions(userId: string, currentSessionId: string) {
    return this.sessions.listSessions(userId, currentSessionId);
  }

  revokeSession(userId: string, sessionId: string) {
    return this.sessions.revokeSession(userId, sessionId);
  }

  revokeOtherSessions(userId: string, currentSessionId: string) {
    return this.sessions.revokeOtherSessions(userId, currentSessionId);
  }

  getMe(principal: AuthPrincipal) {
    return this.sessions.getMe(principal);
  }

  switchInstitution(
    principal: AuthPrincipal,
    institutionId: string,
    meta: { ip: string; userAgent: string },
  ) {
    return this.sessions.switchInstitution(principal, institutionId, meta);
  }

  inspectInvitation(rawToken: string, loggedInEmail?: string) {
    return this.invitations.inspectInvitation(rawToken, loggedInEmail);
  }

  acceptInvitation(dto: AcceptInvitationRequest, meta: { ip: string; userAgent: string }) {
    return this.invitations.acceptInvitation(dto, meta);
  }

  updateProfile(userId: string, dto: UpdateProfileRequest) {
    return this.profile.updateProfile(userId, dto);
  }

  setupTwoFactor(userId: string) {
    return this.profile.setupTwoFactor(userId);
  }

  enableTwoFactor(userId: string, code: string) {
    return this.profile.enableTwoFactor(userId, code);
  }

  disableTwoFactor(userId: string) {
    return this.profile.disableTwoFactor(userId);
  }

  getNotifications(userId: string) {
    return this.profile.getNotifications(userId);
  }

  updateNotifications(userId: string, prefs: NotificationPreferences) {
    return this.profile.updateNotifications(userId, prefs);
  }
}
