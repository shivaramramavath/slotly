import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Inject,
  Post,
  Query,
  Req,
  Res,
} from '@nestjs/common';
import { GoogleSignupCompleteSchema } from '@slotly/contracts';
import type { Request, Response } from 'express';
import { z } from 'zod';
import { AppConfigService } from '../../../../../config/config.service.js';
import type { RequestWithId } from '../../../../../shared/common/middleware/request-id.middleware.js';
import { ZodValidationPipe } from '../../../../../shared/common/pipes/zod-validation.pipe.js';
import { GoogleOAuthService } from '../../../application/use-cases/google-oauth/google-oauth.service.js';
import type { AuthPrincipal, OAuthIntent } from '../../../domain/entities.js';
import { clientMeta, setAuthCookies } from '../helpers/auth-cookie.helper.js';
import { CurrentPrincipal, Public, RequireRole } from '../decorators/decorators.js';

const STATE_COOKIE = 'slotly_oauth_state';

@Controller('auth/google')
export class GoogleOAuthController {
  constructor(
    @Inject(GoogleOAuthService) private readonly google: GoogleOAuthService,
    @Inject(AppConfigService) private readonly config: AppConfigService,
  ) {}

  @Public()
  @Get('start')
  async start(
    @Query('intent') intentParam: string | undefined,
    @Query('invitationToken') invitationToken: string | undefined,
    @Query('redirect') redirect: string | undefined,
    @Res() res: Response,
  ) {
    const intent: OAuthIntent =
      intentParam === 'signup' || intentParam === 'accept-invite' ? intentParam : 'login';
    const { url, stateCookie } = await this.google.startOAuth({
      intent,
      invitationToken,
      redirect,
    });
    res.cookie(STATE_COOKIE, stateCookie, {
      httpOnly: true,
      secure: this.config.auth.cookieSecure,
      sameSite: 'lax',
      path: '/',
      maxAge: this.config.auth.oauthStateTtlSeconds * 1000,
    });
    res.redirect(url);
  }

  @RequireRole('DESIGNER', 'FACULTY', 'STUDENT', 'VIEWER', 'SUPER_ADMIN')
  @Post('link')
  async startLink(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Res({ passthrough: true }) res: Response,
  ) {
    const { url, stateCookie } = await this.google.startOAuth({
      intent: 'link',
      redirect: '/settings/security',
      linkUserId: principal.userId,
    });
    res.cookie(STATE_COOKIE, stateCookie, {
      httpOnly: true,
      secure: this.config.auth.cookieSecure,
      sameSite: 'lax',
      path: '/',
      maxAge: this.config.auth.oauthStateTtlSeconds * 1000,
    });
    return { url };
  }

  @Public()
  @Get('callback')
  async callback(
    @Query('code') code: string | undefined,
    @Query('state') state: string | undefined,
    @Query('error') error: string | undefined,
    @Req() req: Request & RequestWithId,
    @Res() res: Response,
  ) {
    const stateCookie = req.cookies?.[STATE_COOKIE] as string | undefined;
    res.clearCookie(STATE_COOKIE, { path: '/' });

    const result = await this.google.handleCallback(
      { code, state, stateCookie, error },
      clientMeta(req),
    );
    if (result.tokens) {
      setAuthCookies(res, result.tokens, this.config.auth.cookieSecure, this.config.auth);
    }
    res.redirect(result.redirectTo);
  }

  @Public()
  @HttpCode(200)
  @Post('signup-complete')
  async completeSignup(
    @Body(new ZodValidationPipe(GoogleSignupCompleteSchema))
    body: z.infer<typeof GoogleSignupCompleteSchema>,
    @Req() req: RequestWithId,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.google.completeGoogleSignup(body, clientMeta(req));
    setAuthCookies(res, result.tokens, this.config.auth.cookieSecure, this.config.auth);
    return {
      userId: result.userId,
      institutionId: result.institutionId,
      csrfToken: result.tokens.csrfToken,
    };
  }

  @RequireRole('DESIGNER', 'FACULTY', 'STUDENT', 'VIEWER', 'SUPER_ADMIN')
  @Delete()
  async unlink(@CurrentPrincipal() principal: AuthPrincipal) {
    await this.google.unlinkGoogle(principal.userId);
    return { ok: true };
  }
}
