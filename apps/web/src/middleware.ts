import { NextResponse, type NextRequest } from 'next/server';
import { getServerEnv } from '@/config/env';
import { decideRouteAccess, type SessionSummary } from '@/config/route-access';

function parseCookieMap(cookieHeader: string | null): Map<string, string> {
  const map = new Map<string, string>();
  if (!cookieHeader) return map;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    map.set(part.slice(0, idx).trim(), part.slice(idx + 1).trim());
  }
  return map;
}

export function mergeSetCookiesIntoHeader(
  existingHeader: string | null,
  setCookies: readonly string[],
): string {
  const map = parseCookieMap(existingHeader);
  for (const sc of setCookies) {
    const firstPart = sc.split(';')[0] ?? '';
    const idx = firstPart.indexOf('=');
    if (idx <= 0) continue;
    const name = firstPart.slice(0, idx).trim();
    const val = firstPart.slice(idx + 1).trim();
    if (val) map.set(name, val);
    else map.delete(name);
  }
  return Array.from(map.entries())
    .map(([k, v]) => `${k}=${v}`)
    .join('; ');
}

function readSetCookieHeaders(res: Response): string[] {
  const hdrs = res.headers as Headers & { getSetCookie?: () => string[] };
  if (typeof hdrs.getSetCookie === 'function') {
    return hdrs.getSetCookie();
  }
  const single = res.headers.get('set-cookie');
  return single ? [single] : [];
}

export async function refreshWithCookies(
  cookieHeader: string | null,
  apiUrl: string,
  timeoutMs: number,
  fetchFn: typeof fetch = fetch,
): Promise<{ cookieHeader: string; setCookies: string[] } | null> {
  if (!cookieHeader) return null;
  try {
    const res = await fetchFn(`${apiUrl.replace(/\/$/, '')}/auth/refresh`, {
      method: 'POST',
      headers: { cookie: cookieHeader },
      cache: 'no-store',
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!res.ok) return null;
    const setCookies = readSetCookieHeaders(res);
    if (setCookies.length === 0) return null;
    return {
      cookieHeader: mergeSetCookiesIntoHeader(cookieHeader, setCookies),
      setCookies,
    };
  } catch {
    return null;
  }
}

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
    return null;
  }
}

export async function middleware(request: NextRequest) {
  const { pathname, searchParams } = request.nextUrl;
  const env = getServerEnv();
  const apiUrl = env.internalApiUrl ?? env.apiUrl;
  const cookieHeader = request.headers.get('cookie');
  const hasAccess = Boolean(request.cookies.get(env.cookieName)?.value);
  const hasRefresh = Boolean(request.cookies.get('slotly_refresh')?.value);

  let effectiveCookieHeader = cookieHeader;
  let refreshedSetCookies: string[] = [];
  let session: SessionSummary | null = null;

  if (hasAccess) {
    session = await fetchSessionSummary(effectiveCookieHeader, apiUrl, env.sessionCheckTimeoutMs);
  }

  if (!session && hasRefresh) {
    const refreshed = await refreshWithCookies(
      effectiveCookieHeader,
      apiUrl,
      env.sessionCheckTimeoutMs,
    );
    if (refreshed) {
      effectiveCookieHeader = refreshed.cookieHeader;
      refreshedSetCookies = refreshed.setCookies;
      session = await fetchSessionSummary(effectiveCookieHeader, apiUrl, env.sessionCheckTimeoutMs);
    }
  }

  const decision = decideRouteAccess(pathname, session, searchParams.get('next'));
  if (decision.action === 'redirect') {
    const res = NextResponse.redirect(new URL(decision.location, request.url));
    res.headers.set('Cache-Control', 'no-store, private');
    for (const sc of refreshedSetCookies) {
      res.headers.append('set-cookie', sc);
    }
    return res;
  }

  const requestHeaders = new Headers(request.headers);
  if (refreshedSetCookies.length > 0 && effectiveCookieHeader) {
    requestHeaders.set('cookie', effectiveCookieHeader);
  }

  const res = NextResponse.next({ request: { headers: requestHeaders } });
  if (decision.cachePrivate) {
    res.headers.set('Cache-Control', 'no-store, private');
  }
  for (const sc of refreshedSetCookies) {
    res.headers.append('set-cookie', sc);
  }
  return res;
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)'],
};
