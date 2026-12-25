import {
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  HttpCode,
  Inject,
  Param,
  Patch,
  Post,
  Req,
  Res,
  UnauthorizedException,
} from '@nestjs/common';
import { AppConfigService } from '../../../../../config/config.service.js';
import {
  AcceptInvitationRequestSchema,
  ChangePasswordRequestSchema,
  ChangePendingEmailRequestSchema,
  ForgotPasswordRequestSchema,
  LoginRequestSchema,
  NotificationPreferencesSchema,
  ResetPasswordRequestSchema,
  SignUpRequestSchema,
  SwitchInstitutionRequestSchema,
  UpdateProfileRequestSchema,
  VerifyEmailRequestSchema,
} from '@slotly/contracts';
import type { Request, Response } from 'express';
import { z } from 'zod';
import type { RequestWithId } from '../../../../../shared/common/middleware/request-id.middleware.js';
import { ZodValidationPipe } from '../../../../../shared/common/pipes/zod-validation.pipe.js';
import { AuthService } from '../../../application/services/auth.service.js';
import { clearAuthCookies, clientMeta, setAuthCookies } from '../helpers/auth-cookie.helper.js';
import type { AuthPrincipal } from '../../../domain/entities.js';
import type { AuthenticatedRequest } from '../guards/auth.guard.js';
import { AllowUnverified, CurrentPrincipal, Public, RequireRole } from '../decorators/decorators.js';

@Controller()
export class AuthController {
  constructor(
    @Inject(AuthService) private readonly auth: AuthService,
    @Inject(AppConfigService) private readonly config: AppConfigService,
  ) {}

  @Public()
  @Post('auth/signup')
  async signUp(
    @Body(new ZodValidationPipe(SignUpRequestSchema)) body: z.infer<typeof SignUpRequestSchema>,
    @Req() req: RequestWithId,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.auth.signUp(body, clientMeta(req));
    setAuthCookies(res, result.tokens, this.config.auth.cookieSecure, this.config.auth);
    return {
      userId: result.userId,
      institutionId: result.institutionId,
      csrfToken: result.tokens.csrfToken,
    };
  }

  @Public()
  @HttpCode(200)
  @Post('auth/login')
  async login(
    @Body(new ZodValidationPipe(LoginRequestSchema)) body: z.infer<typeof LoginRequestSchema>,
    @Req() req: RequestWithId,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.auth.login(body, clientMeta(req));
    setAuthCookies(res, result.tokens, this.config.auth.cookieSecure, this.config.auth);
    return {
      needsInstitutionChoice: result.needsInstitutionChoice,
      needsVerification: result.needsVerification,
      csrfToken: result.tokens.csrfToken,
    };
  }

  @Public()
  @HttpCode(200)
  @Post('auth/verify-email')
  async verifyEmail(
    @Body(new ZodValidationPipe(VerifyEmailRequestSchema))
    body: z.infer<typeof VerifyEmailRequestSchema>,
  ) {
    return this.auth.verifyEmail(body.token);
  }

  @AllowUnverified()
  @HttpCode(200)
  @Post('auth/resend-verification')
  async resendVerification(@CurrentPrincipal() principal: AuthPrincipal) {
    return this.auth.resendVerification(principal);
  }

  @AllowUnverified()
  @HttpCode(200)
  @Post('auth/change-pending-email')
  async changePendingEmail(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Body(new ZodValidationPipe(ChangePendingEmailRequestSchema))
    body: z.infer<typeof ChangePendingEmailRequestSchema>,
  ) {
    await this.auth.changePendingEmail(principal, body.newEmail);
    return { ok: true };
  }

  @Public()
  @HttpCode(200)
  @Post('auth/forgot-password')
  async forgotPassword(
    @Body(new ZodValidationPipe(ForgotPasswordRequestSchema))
    body: z.infer<typeof ForgotPasswordRequestSchema>,
  ) {
    return this.auth.forgotPassword(body);
  }

  @Public()
  @HttpCode(200)
  @Post('auth/reset-password')
  async resetPassword(
    @Body(new ZodValidationPipe(ResetPasswordRequestSchema))
    body: z.infer<typeof ResetPasswordRequestSchema>,
  ) {
    return this.auth.resetPassword(body);
  }

  @Public()
  @HttpCode(200)
  @Post('auth/refresh')
  async refresh(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const rawRefresh = req.cookies?.slotly_refresh;
    if (typeof rawRefresh !== 'string' || !rawRefresh) {
      throw new UnauthorizedException({
        code: 'UNAUTHORIZED',
        message: 'Refresh token missing',
      });
    }
    const tokens = await this.auth.refreshSession(rawRefresh, clientMeta(req));
    setAuthCookies(res, tokens, this.config.auth.cookieSecure, this.config.auth);
    return {
      ok: true,
      csrfToken: tokens.csrfToken,
      accessExpiresInSeconds: tokens.accessExpiresInSeconds,
      sessionExpiresAt: tokens.sessionExpiresAt.toISOString(),
    };
  }

  @AllowUnverified()
  @HttpCode(200)
  @Post('auth/logout')
  async logout(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Res({ passthrough: true }) res: Response,
  ) {
    await this.auth.logout(principal.sessionId, principal.userId);
    clearAuthCookies(res, this.config.auth);
    return { ok: true };
  }

  @Get('auth/sessions')
  async listSessions(@CurrentPrincipal() principal: AuthPrincipal) {
    return { sessions: await this.auth.listSessions(principal.userId, principal.sessionId) };
  }

  @Delete('auth/sessions/:id')
  async revokeSession(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id') id: string,
  ) {
    await this.auth.revokeSession(principal.userId, id);
    return { ok: true };
  }

  @HttpCode(200)
  @Post('auth/sessions/revoke-others')
  async revokeOthers(@CurrentPrincipal() principal: AuthPrincipal) {
    await this.auth.revokeOtherSessions(principal.userId, principal.sessionId);
    return { ok: true };
  }

  @AllowUnverified()
  @Get('auth/session-check')
  sessionCheck(@CurrentPrincipal() principal: AuthPrincipal) {
    return {
      authenticated: true,
      emailVerified: principal.emailVerified,
      accountStatus: principal.accountStatus,
      platformRole: principal.platformRole,
      role: principal.role,
      membershipStatus:
        principal.platformRole === 'SUPER_ADMIN'
          ? 'ACTIVE'
          : principal.institutionId
            ? 'ACTIVE'
            : null,
    };
  }

  @AllowUnverified()
  @Get('me')
  async getMe(@CurrentPrincipal() principal: AuthPrincipal) {
    return this.auth.getMe(principal);
  }

  @HttpCode(200)
  @Post('session/switch')
  async switchInstitution(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Body(new ZodValidationPipe(SwitchInstitutionRequestSchema))
    body: z.infer<typeof SwitchInstitutionRequestSchema>,
    @Req() req: RequestWithId,
    @Res({ passthrough: true }) res: Response,
  ) {
    const tokens = await this.auth.switchInstitution(
      principal,
      body.institutionId,
      clientMeta(req),
    );
    setAuthCookies(res, tokens, this.config.auth.cookieSecure, this.config.auth);
    return { ok: true, csrfToken: tokens.csrfToken };
  }

  @Public()
  @Get('invitations/:token')
  async inspectInvitation(@Param('token') token: string, @Req() req: Request) {
    const emailHint = typeof req.query.email === 'string' ? req.query.email : undefined;
    return this.auth.inspectInvitation(token, emailHint);
  }

  @Public()
  @HttpCode(200)
  @Post('invitations/accept')
  async acceptInvitation(
    @Body(new ZodValidationPipe(AcceptInvitationRequestSchema))
    body: z.infer<typeof AcceptInvitationRequestSchema>,
    @Req() req: RequestWithId,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.auth.acceptInvitation(body, clientMeta(req));
    setAuthCookies(res, result.tokens, this.config.auth.cookieSecure, this.config.auth);
    return {
      institutionId: result.institutionId,
      role: result.role,
      csrfToken: result.tokens.csrfToken,
    };
  }

  @Patch('settings/profile')
  async updateProfile(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Body(new ZodValidationPipe(UpdateProfileRequestSchema))
    body: z.infer<typeof UpdateProfileRequestSchema>,
  ) {
    return this.auth.updateProfile(principal.userId, body);
  }

  @HttpCode(200)
  @Post('settings/change-password')
  async changePassword(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Body(new ZodValidationPipe(ChangePasswordRequestSchema))
    body: z.infer<typeof ChangePasswordRequestSchema>,
  ) {
    return this.auth.changePassword(principal.userId, body);
  }

  @Post('settings/2fa/setup')
  async setupTwoFactor(@CurrentPrincipal() principal: AuthPrincipal) {
    return this.auth.setupTwoFactor(principal.userId);
  }

  @HttpCode(200)
  @Post('settings/2fa/enable')
  async enableTwoFactor(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Body(new ZodValidationPipe(z.object({ code: z.string().length(6) })))
    body: { code: string },
  ) {
    return this.auth.enableTwoFactor(principal.userId, body.code);
  }

  @HttpCode(200)
  @Post('settings/2fa/disable')
  async disableTwoFactor(@CurrentPrincipal() principal: AuthPrincipal) {
    return this.auth.disableTwoFactor(principal.userId);
  }

  @Get('settings/notifications')
  async getNotifications(@CurrentPrincipal() principal: AuthPrincipal) {
    return this.auth.getNotifications(principal.userId);
  }

  @Patch('settings/notifications')
  async updateNotifications(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Body(new ZodValidationPipe(NotificationPreferencesSchema))
    body: z.infer<typeof NotificationPreferencesSchema>,
  ) {
    return this.auth.updateNotifications(principal.userId, body);
  }

  /**
   * Tenant + CASL boundary probe endpoint for verifying role & cross-tenant isolation.
   */
  @RequireRole('DESIGNER', 'FACULTY')
  @Get('institutions/:institutionId/resources-probe')
  async tenantProbe(
    @Param('institutionId') institutionId: string,
    @Req() req: AuthenticatedRequest,
  ) {
    if (req.principal.institutionId !== institutionId) {
      throw new ForbiddenException({
        code: 'TENANT_FORBIDDEN',
        message: 'Cross-tenant access denied',
      });
    }
    if (!req.ability.can('read', 'Timetable')) {
      throw new ForbiddenException({
        code: 'FORBIDDEN',
        message: 'Insufficient ability',
      });
    }
    return { ok: true, institutionId, role: req.principal.role };
  }
}
