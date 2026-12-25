import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import type { Role } from '@slotly/contracts';
import { getServerEnv } from '@/config/env';
import { getRoleHome, type SessionSummary } from '@/config/route-access';
import { fetchSessionSummary, refreshWithCookies } from '@/middleware';

export async function requireRole(allowedRoles: readonly Role[]): Promise<void> {
  const env = getServerEnv();
  const apiUrl = env.internalApiUrl ?? env.apiUrl;
  const cookieStore = await cookies();
  const raw = cookieStore.toString();
  const hasAccess = Boolean(cookieStore.get(env.cookieName)?.value);
  const hasRefresh = Boolean(cookieStore.get('slotly_refresh')?.value);

  let session: SessionSummary | null = hasAccess
    ? await fetchSessionSummary(raw, apiUrl, env.sessionCheckTimeoutMs)
    : null;

  if (!session && hasRefresh) {
    const refreshed = await refreshWithCookies(raw, apiUrl, env.sessionCheckTimeoutMs);
    if (refreshed) {
      session = await fetchSessionSummary(
        refreshed.cookieHeader,
        apiUrl,
        env.sessionCheckTimeoutMs,
      );
    }
  }

  if (!session?.authenticated) {
    redirect('/login');
  }
  if (session.accountStatus === 'SUSPENDED') {
    redirect('/account-status?state=suspended');
  }
  if (session.accountStatus === 'DEACTIVATED') {
    redirect('/account-status?state=deactivated');
  }
  if (!session.emailVerified) {
    redirect('/verify-email');
  }

  const effectiveRole: Role | null =
    session.platformRole === 'SUPER_ADMIN' ? 'SUPER_ADMIN' : session.role;
  if (!effectiveRole || !allowedRoles.includes(effectiveRole)) {
    redirect(getRoleHome(session));
  }
}
