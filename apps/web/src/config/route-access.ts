import type { Role } from '@slotly/contracts';

export interface SessionSummary {
  authenticated: boolean;
  emailVerified: boolean;
  accountStatus: 'ACTIVE' | 'UNVERIFIED' | 'SUSPENDED' | 'DEACTIVATED';
  platformRole: 'SUPER_ADMIN' | null;
  role: Role | null;
  membershipStatus: 'ACTIVE' | 'INVITED' | 'SUSPENDED' | 'INACTIVE' | null;
}

export type RouteCategory =
  | 'public'
  | 'guest_only'
  | 'verify_email'
  | 'shared_signed_in'
  | 'role_gated';

export interface RouteAccessRule {
  readonly prefix: string;
  readonly category: RouteCategory;
  readonly allowedRoles?: readonly Role[];
}

export const ROUTE_ACCESS_MAP: readonly RouteAccessRule[] = [
  // 1. Always public
  { prefix: '/invitations', category: 'public' },
  { prefix: '/public', category: 'public' },
  { prefix: '/account-status', category: 'public' },
  { prefix: '/forbidden', category: 'public' },

  // 2. Guest-only
  { prefix: '/login', category: 'guest_only' },
  { prefix: '/signup', category: 'guest_only' },
  { prefix: '/forgot-password', category: 'guest_only' },
  { prefix: '/reset-password', category: 'guest_only' },

  // 3. Email verification gate
  { prefix: '/verify-email', category: 'verify_email' },

  // 4. Shared signed-in pages
  { prefix: '/notifications', category: 'shared_signed_in' },
  { prefix: '/switch-institution', category: 'shared_signed_in' },
  { prefix: '/settings', category: 'shared_signed_in' },

  // 5. Role-gated prefixes
  { prefix: '/dashboard', category: 'role_gated', allowedRoles: ['DESIGNER'] },
  { prefix: '/setup', category: 'role_gated', allowedRoles: ['DESIGNER'] },
  { prefix: '/projects', category: 'role_gated', allowedRoles: ['DESIGNER'] },
  { prefix: '/resources', category: 'role_gated', allowedRoles: ['DESIGNER'] },
  { prefix: '/templates', category: 'role_gated', allowedRoles: ['DESIGNER'] },
  { prefix: '/analytics', category: 'role_gated', allowedRoles: ['DESIGNER'] },
  { prefix: '/manage', category: 'role_gated', allowedRoles: ['DESIGNER'] },
  { prefix: '/faculty', category: 'role_gated', allowedRoles: ['FACULTY'] },
  { prefix: '/availability', category: 'role_gated', allowedRoles: ['FACULTY'] },
  { prefix: '/student', category: 'role_gated', allowedRoles: ['STUDENT'] },
  { prefix: '/viewer', category: 'role_gated', allowedRoles: ['VIEWER'] },
  { prefix: '/admin', category: 'role_gated', allowedRoles: ['SUPER_ADMIN'] },
];

export function sanitizeNextPath(nextParam: string | null | undefined): string | null {
  if (!nextParam) return null;
  if (!nextParam.startsWith('/') || nextParam.startsWith('//')) return null;
  if (nextParam.includes('\\') || /^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(nextParam)) return null;
  return nextParam;
}

export function getRoleHome(session: SessionSummary): string {
  if (session.platformRole === 'SUPER_ADMIN') return '/admin';
  if (session.membershipStatus && session.membershipStatus !== 'ACTIVE') {
    return '/switch-institution';
  }
  switch (session.role) {
    case 'DESIGNER':
      return '/dashboard';
    case 'FACULTY':
      return '/faculty';
    case 'STUDENT':
      return '/student';
    case 'VIEWER':
      return '/viewer';
    default:
      return '/switch-institution';
  }
}

export type RouteDecision =
  | { action: 'allow'; cachePrivate: boolean }
  | { action: 'redirect'; location: string; reason: string };

function matchRule(pathname: string): RouteAccessRule | undefined {
  return ROUTE_ACCESS_MAP.find(
    (r) => pathname === r.prefix || pathname.startsWith(`${r.prefix}/`),
  );
}

export function decideRouteAccess(
  pathname: string,
  session: SessionSummary | null,
  nextParam?: string | null,
): RouteDecision {
  const rule = matchRule(pathname);

  // 1. Public pages are always reachable
  if (rule?.category === 'public') {
    return { action: 'allow', cachePrivate: false };
  }

  // 2. Guest-only pages
  if (rule?.category === 'guest_only') {
    if (session?.authenticated) {
      if (session.accountStatus === 'SUSPENDED') {
        return { action: 'redirect', location: '/account-status?state=suspended', reason: 'suspended' };
      }
      if (session.accountStatus === 'DEACTIVATED') {
        return { action: 'redirect', location: '/account-status?state=deactivated', reason: 'deactivated' };
      }
      if (!session.emailVerified) {
        return { action: 'redirect', location: '/verify-email', reason: 'unverified' };
      }
      const safeNext = sanitizeNextPath(nextParam);
      return { action: 'redirect', location: safeNext ?? getRoleHome(session), reason: 'already_signed_in' };
    }
    return { action: 'allow', cachePrivate: false };
  }

  // 2b. Root landing page stays static for guests; signed-in users redirect in middleware
  if (pathname === '/' && !session?.authenticated) {
    return { action: 'allow', cachePrivate: false };
  }

  // Unknown paths fall through to Next.js 404 when not root
  if (!rule && pathname !== '/') {
    return { action: 'allow', cachePrivate: false };
  }

  // 3. Everything else requires an authenticated session
  if (!session?.authenticated) {
    const target = sanitizeNextPath(pathname);
    const loginUrl = target && target !== '/' ? `/login?next=${encodeURIComponent(target)}` : '/login';
    return { action: 'redirect', location: loginUrl, reason: 'unauthenticated' };
  }

  // 4. Suspended / deactivated accounts -> account status page only
  if (session.accountStatus === 'SUSPENDED') {
    return { action: 'redirect', location: '/account-status?state=suspended', reason: 'suspended' };
  }
  if (session.accountStatus === 'DEACTIVATED') {
    return { action: 'redirect', location: '/account-status?state=deactivated', reason: 'deactivated' };
  }

  // 5. Email not verified -> verify-email only; verified users bounced away from it
  if (!session.emailVerified) {
    if (rule?.category === 'verify_email') {
      return { action: 'allow', cachePrivate: true };
    }
    return { action: 'redirect', location: '/verify-email', reason: 'unverified' };
  }
  if (rule?.category === 'verify_email') {
    return { action: 'redirect', location: getRoleHome(session), reason: 'already_verified' };
  }

  // 6. Inactive membership -> switch-institution only (unless Super Admin)
  if (
    session.platformRole !== 'SUPER_ADMIN' &&
    session.membershipStatus !== 'ACTIVE' &&
    pathname !== '/switch-institution'
  ) {
    return { action: 'redirect', location: '/switch-institution', reason: 'inactive_membership' };
  }

  // 7. Signed-in shared pages
  if (rule?.category === 'shared_signed_in') {
    return { action: 'allow', cachePrivate: true };
  }

  // 8. Root path -> role home
  if (pathname === '/') {
    return { action: 'redirect', location: getRoleHome(session), reason: 'root_role_home' };
  }

  // 9. Role gating by prefix
  if (rule?.category === 'role_gated') {
    const effectiveRole: Role | null =
      session.platformRole === 'SUPER_ADMIN' ? 'SUPER_ADMIN' : session.role;
    if (!effectiveRole || !rule.allowedRoles?.includes(effectiveRole)) {
      return { action: 'redirect', location: getRoleHome(session), reason: 'wrong_role' };
    }
    return { action: 'allow', cachePrivate: true };
  }

  return { action: 'allow', cachePrivate: false };
}
