import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import type { Role } from '@slotly/contracts';
import { getServerEnv } from '@/config/env';
import { getRoleHome } from '@/config/route-access';
import { fetchSessionSummary } from '@/middleware';

export async function requireRole(allowedRoles: readonly Role[]): Promise<void> {
  const env = getServerEnv();
  const cookieStore = await cookies();
  const raw = cookieStore.toString();
  const hasAccess = Boolean(cookieStore.get(env.cookieName)?.value);

  const session = hasAccess
    ? await fetchSessionSummary(raw, env.internalApiUrl ?? env.apiUrl, env.sessionCheckTimeoutMs)
    : null;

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
