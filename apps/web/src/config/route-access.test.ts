import { readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { fetchSessionSummary } from '../middleware';
import {
  decideRouteAccess,
  ROUTE_ACCESS_MAP,
  sanitizeNextPath,
  type SessionSummary,
} from './route-access';

const activeDesigner: SessionSummary = {
  authenticated: true,
  emailVerified: true,
  accountStatus: 'ACTIVE',
  platformRole: null,
  role: 'DESIGNER',
  membershipStatus: 'ACTIVE',
};

const activeFaculty: SessionSummary = {
  ...activeDesigner,
  role: 'FACULTY',
};

const superAdmin: SessionSummary = {
  authenticated: true,
  emailVerified: true,
  accountStatus: 'ACTIVE',
  platformRole: 'SUPER_ADMIN',
  role: 'SUPER_ADMIN',
  membershipStatus: 'ACTIVE',
};

function collectPageUrls(appDir: string, prefix = ''): string[] {
  const urls: string[] = [];
  for (const entry of readdirSync(appDir, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      if (entry.name.startsWith('@') || entry.name.startsWith('(..)')) continue;
      const seg = entry.name.startsWith('(') && entry.name.endsWith(')') ? '' : `/${entry.name}`;
      urls.push(...collectPageUrls(join(appDir, entry.name), `${prefix}${seg}`));
    } else if (entry.name === 'page.tsx') {
      urls.push(prefix || '/');
    }
  }
  return urls.sort();
}

describe('route-access decision & coverage', () => {
  it('blocks open redirects on next parameter', () => {
    expect(sanitizeNextPath('/projects/123')).toBe('/projects/123');
    expect(sanitizeNextPath('//evil.com')).toBeNull();
    expect(sanitizeNextPath('https://evil.com')).toBeNull();
    expect(sanitizeNextPath('/\\evil.com')).toBeNull();
  });

  it('allows public routes and landing page unauthenticated and bounces signed-in users to role home', () => {
    expect(decideRouteAccess('/', null).action).toBe('allow');
    expect(decideRouteAccess('/', activeDesigner)).toEqual({
      action: 'redirect',
      location: '/dashboard',
      reason: 'root_role_home',
    });
    expect(decideRouteAccess('/invitations/tok1', null).action).toBe('allow');
    expect(decideRouteAccess('/public/share1', null).action).toBe('allow');
    expect(decideRouteAccess('/login', null).action).toBe('allow');

    const res = decideRouteAccess('/login', activeFaculty, '/faculty');
    expect(res).toEqual({ action: 'redirect', location: '/faculty', reason: 'already_signed_in' });
  });

  it('enforces unauthenticated, suspended, deactivated, unverified, and inactive membership gates', () => {
    expect(decideRouteAccess('/dashboard', null)).toEqual({
      action: 'redirect',
      location: '/login?next=%2Fdashboard',
      reason: 'unauthenticated',
    });

    expect(
      decideRouteAccess('/dashboard', { ...activeDesigner, accountStatus: 'SUSPENDED' }),
    ).toEqual({
      action: 'redirect',
      location: '/account-status?state=suspended',
      reason: 'suspended',
    });

    expect(
      decideRouteAccess('/dashboard', { ...activeDesigner, accountStatus: 'DEACTIVATED' }),
    ).toEqual({
      action: 'redirect',
      location: '/account-status?state=deactivated',
      reason: 'deactivated',
    });

    expect(
      decideRouteAccess('/dashboard', { ...activeDesigner, emailVerified: false }),
    ).toEqual({
      action: 'redirect',
      location: '/verify-email',
      reason: 'unverified',
    });

    expect(decideRouteAccess('/verify-email', activeDesigner)).toEqual({
      action: 'redirect',
      location: '/dashboard',
      reason: 'already_verified',
    });

    expect(
      decideRouteAccess('/dashboard', { ...activeDesigner, membershipStatus: 'INVITED' }),
    ).toEqual({
      action: 'redirect',
      location: '/switch-institution',
      reason: 'inactive_membership',
    });
  });

  it('enforces role gating and keeps Super Admin platform-only', () => {
    expect(decideRouteAccess('/dashboard', activeFaculty)).toEqual({
      action: 'redirect',
      location: '/faculty',
      reason: 'wrong_role',
    });
    expect(decideRouteAccess('/dashboard', superAdmin)).toEqual({
      action: 'redirect',
      location: '/admin',
      reason: 'wrong_role',
    });
    expect(decideRouteAccess('/admin/institutions', activeDesigner)).toEqual({
      action: 'redirect',
      location: '/dashboard',
      reason: 'wrong_role',
    });
    expect(decideRouteAccess('/admin/institutions', superAdmin).action).toBe('allow');
    expect(decideRouteAccess('/nonexistent-404', activeDesigner).action).toBe('allow');
  });

  it('classifies every page.tsx under apps/web/src/app in ROUTE_ACCESS_MAP', () => {
    const appDir = resolve(import.meta.dirname, '../app');
    const urls = collectPageUrls(appDir).filter((u) => u !== '/');
    for (const url of urls) {
      const matched = ROUTE_ACCESS_MAP.some(
        (r) => url === r.prefix || url.startsWith(`${r.prefix}/`),
      );
      expect(matched, `Route ${url} is not classified in ROUTE_ACCESS_MAP`).toBe(true);
    }
  });

  it('fails closed in middleware fetchSessionSummary on 500 or timeout', async () => {
    const failFetch = vi.fn().mockResolvedValue(new Response('err', { status: 500 }));
    expect(
      await fetchSessionSummary('slotly_access=abc', 'http://127.0.0.1:3001', 500, failFetch),
    ).toBeNull();

    const timeoutFetch = vi.fn().mockRejectedValue(new DOMException('Timeout', 'TimeoutError'));
    expect(
      await fetchSessionSummary('slotly_access=abc', 'http://127.0.0.1:3001', 500, timeoutFetch),
    ).toBeNull();
  });
});
