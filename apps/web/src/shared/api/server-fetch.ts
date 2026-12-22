import { cookies } from 'next/headers';
import { QueryClient } from '@tanstack/react-query';
import { getServerEnv } from '@/config/env';

/**
 * Per-request server-side API fetch forwarding the caller's session cookie.
 * Always uses `cache: 'no-store'` so private tenant data is never shared across users.
 */
export async function serverApiFetch<T>(path: string): Promise<T | null> {
  try {
    const env = getServerEnv();
    const cookieStore = await cookies();
    const rawCookie = cookieStore.toString();
    if (!rawCookie) return null;

    const base = (env.internalApiUrl ?? env.apiUrl).replace(/\/$/, '');
    const res = await fetch(`${base}${path.startsWith('/') ? path : `/${path}`}`, {
      method: 'GET',
      headers: { cookie: rawCookie },
      cache: 'no-store',
      signal: AbortSignal.timeout(env.sessionCheckTimeoutMs),
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

export function createServerQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 30_000,
        retry: false,
      },
    },
  });
}
