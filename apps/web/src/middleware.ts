import { NextResponse, type NextRequest } from 'next/server';
import { getServerEnv } from '@/config/env';
import { decideRouteAccess, type SessionSummary } from '@/config/route-access';

export async function fetchSessionSummary(
  cookieHeader: string | null,
  apiUrl: string,
  timeoutMs: number,
  fetchFn: typeof fetch = fetch,
): Promise<SessionSummary | null> {
  if (!cookieHeader) return null;
  try {
    const res = await fetchFn(`${apiUrl.replace(/\/$/, '')}/auth/session-check`, {
      method: 'GET',
      headers: { cookie: cookieHeader },
      cache: 'no-store',
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (res.ok) {
      return (await res.json()) as SessionSummary;
    }
    if (res.status === 403) {
      const body = (await res.json().catch(() => ({}))) as { code?: string };
      if (body.code === 'ACCOUNT_SUSPENDED') {
        return {
          authenticated: true,
          emailVerified: true,
          accountStatus: 'SUSPENDED',
          platformRole: null,
          role: null,
          membershipStatus: null,
        };
      }
      if (body.code === 'ACCOUNT_DEACTIVATED') {
        return {
          authenticated: true,
          emailVerified: true,
          accountStatus: 'DEACTIVATED',
          platformRole: null,
          role: null,
          membershipStatus: null,
        };
      }
    }
    return null;
  } catch {
    // Fail closed on error or timeout
    return null;
  }
}

export async function middleware(request: NextRequest) {
  const { pathname, searchParams } = request.nextUrl;
  const env = getServerEnv();
  const cookieName = env.cookieName;
  const hasCookie = Boolean(request.cookies.get(cookieName)?.value);

  const session = hasCookie
    ? await fetchSessionSummary(
        request.headers.get('cookie'),
        env.internalApiUrl ?? env.apiUrl,
        env.sessionCheckTimeoutMs,
      )
    : null;

  const decision = decideRouteAccess(pathname, session, searchParams.get('next'));
  if (decision.action === 'redirect') {
    const res = NextResponse.redirect(new URL(decision.location, request.url));
    res.headers.set('Cache-Control', 'no-store, private');
    return res;
  }

  const res = NextResponse.next();
  if (decision.cachePrivate) {
    res.headers.set('Cache-Control', 'no-store, private');
  }
  return res;
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)'],
};
