import type { Response } from 'express';
import type { RequestWithId } from '../../../shared/presentation/request-id.middleware.js';
import type { AuthTokenBundle } from '../application/auth.service.js';

export function setAuthCookies(res: Response, tokens: AuthTokenBundle, secure: boolean): void {
  res.cookie('slotly_access', tokens.accessToken, {
    httpOnly: true,
    secure,
    sameSite: 'lax',
    path: '/',
    maxAge: 15 * 60 * 1000,
  });
  res.cookie('slotly_refresh', tokens.refreshToken, {
    httpOnly: true,
    secure,
    sameSite: 'lax',
    path: '/',
    maxAge: 30 * 24 * 60 * 60 * 1000,
  });
  res.cookie('slotly_csrf', tokens.csrfToken, {
    httpOnly: false,
    secure,
    sameSite: 'lax',
    path: '/',
    maxAge: 30 * 24 * 60 * 60 * 1000,
  });
}

export function clearAuthCookies(res: Response): void {
  res.clearCookie('slotly_access', { path: '/' });
  res.clearCookie('slotly_refresh', { path: '/' });
  res.clearCookie('slotly_csrf', { path: '/' });
}

export function clientMeta(req: RequestWithId) {
  return {
    ip: req.ip || '127.0.0.1',
    userAgent: String(req.headers['user-agent'] ?? 'unknown'),
    requestId: req.requestId,
  };
}
