import type { AuthConfig } from '@slotly/config';
import type { Response } from 'express';
import type { RequestWithId } from '../../../../../shared/common/middleware/request-id.middleware.js';
import type { AuthTokenBundle } from '../../../application/services/auth.service.js';

export function setAuthCookies(
  res: Response,
  tokens: AuthTokenBundle,
  secure: boolean,
  authCfg?: Partial<AuthConfig>,
): void {
  const accessName = authCfg?.cookieName ?? 'slotly_access';
  const sameSite = authCfg?.cookieSameSite ?? 'lax';
  const domain = authCfg?.cookieDomain;
  const accessMaxAge = (authCfg?.jwtAccessTtlSeconds ?? 900) * 1000;
  const refreshMaxAge = (authCfg?.jwtRefreshTtlSeconds ?? 30 * 24 * 60 * 60) * 1000;
  const persistent = tokens.rememberMe !== false;

  res.cookie(accessName, tokens.accessToken, {
    httpOnly: true,
    secure,
    sameSite,
    ...(domain ? { domain } : {}),
    path: '/',
    maxAge: accessMaxAge,
  });
  res.cookie('slotly_refresh', tokens.refreshToken, {
    httpOnly: true,
    secure,
    sameSite,
    ...(domain ? { domain } : {}),
    path: '/',
    ...(persistent ? { maxAge: refreshMaxAge } : {}),
  });
  res.cookie('slotly_csrf', tokens.csrfToken, {
    httpOnly: false,
    secure,
    sameSite,
    ...(domain ? { domain } : {}),
    path: '/',
    ...(persistent ? { maxAge: refreshMaxAge } : {}),
  });
}

export function clearAuthCookies(res: Response, authCfg?: Partial<AuthConfig>): void {
  const accessName = authCfg?.cookieName ?? 'slotly_access';
  const domain = authCfg?.cookieDomain;
  const opts = { path: '/', ...(domain ? { domain } : {}) };
  res.clearCookie(accessName, opts);
  res.clearCookie('slotly_refresh', opts);
  res.clearCookie('slotly_csrf', opts);
}

export function clientMeta(req: RequestWithId) {
  return {
    ip: req.ip || '127.0.0.1',
    userAgent: String(req.headers['user-agent'] ?? 'unknown'),
    requestId: req.requestId,
  };
}
