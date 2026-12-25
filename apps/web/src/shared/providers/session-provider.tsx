'use client';

import * as React from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { MeResponse } from '@slotly/contracts';
import { ApiClientError, apiFetch } from '@/shared/api/api-client';

export function SessionProvider({ children }: { children: React.ReactNode }) {
  const queryClient = useQueryClient();
  const [degraded, setDegraded] = React.useState(false);

  const meQuery = useQuery({
    queryKey: ['auth', 'me'],
    queryFn: () => apiFetch<MeResponse>('/me'),
    retry: (failureCount, err) => {
      if (err instanceof ApiClientError && (err.status === 401 || err.status === 403)) {
        return false;
      }
      return failureCount < 2;
    },
    staleTime: 60_000,
  });

  // Listen for degraded network events from httpClient
  React.useEffect(() => {
    const onDegraded = (ev: Event) => {
      const detail = (ev as CustomEvent<{ degraded?: boolean }>).detail;
      setDegraded(Boolean(detail?.degraded));
    };
    window.addEventListener('slotly:connection-degraded', onDegraded);
    return () => window.removeEventListener('slotly:connection-degraded', onDegraded);
  }, []);

  // Multi-tab BroadcastChannel sync
  React.useEffect(() => {
    if (typeof BroadcastChannel === 'undefined') return;
    const bc = new BroadcastChannel('slotly_auth');
    bc.onmessage = (ev: MessageEvent<{ type?: string }>) => {
      if (ev.data?.type === 'REFRESH_DONE') {
        void queryClient.invalidateQueries({ queryKey: ['auth', 'me'] });
      } else if (ev.data?.type === 'LOGOUT') {
        queryClient.clear();
        if (!window.location.pathname.startsWith('/login')) {
          window.location.href = '/login?reason=session_expired';
        }
      }
    };
    return () => bc.close();
  }, [queryClient]);

  // Proactive silent refresh before access token expires (paused when tab hidden)
  React.useEffect(() => {
    const ttl = meQuery.data?.accessExpiresInSeconds;
    if (!ttl || ttl <= 0) return;

    const refreshDelayMs = Math.max(15_000, (ttl - 60) * 1000);
    let timer: ReturnType<typeof setTimeout> | null = null;

    const triggerRefresh = async () => {
      try {
        await apiFetch('/auth/refresh', { method: 'POST' });
        setDegraded(false);
        void queryClient.invalidateQueries({ queryKey: ['auth', 'me'] });
      } catch (err) {
        if (!(err instanceof ApiClientError) || err.status === 0 || err.status >= 500) {
          setDegraded(true);
        }
      }
    };

    const schedule = () => {
      if (timer) clearTimeout(timer);
      if (document.hidden) return;
      timer = setTimeout(() => {
        void triggerRefresh();
      }, refreshDelayMs);
    };

    const onVisibilityOrOnline = () => {
      if (!document.hidden && navigator.onLine) {
        schedule();
      } else if (timer) {
        clearTimeout(timer);
      }
    };

    schedule();
    document.addEventListener('visibilitychange', onVisibilityOrOnline);
    window.addEventListener('online', onVisibilityOrOnline);
    return () => {
      if (timer) clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVisibilityOrOnline);
      window.removeEventListener('online', onVisibilityOrOnline);
    };
  }, [meQuery.data?.accessExpiresInSeconds, queryClient]);

  return (
    <>
      {degraded ? (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-4 left-4 z-50 flex items-center gap-2 rounded-lg border border-amber-500/40 bg-zinc-950 px-3 py-2 text-xs text-amber-200 shadow-lg"
        >
          <span>Connection lost — reconnecting...</span>
          <button
            type="button"
            onClick={() => void meQuery.refetch()}
            className="underline hover:text-amber-100"
          >
            Retry
          </button>
        </div>
      ) : null}
      {children}
    </>
  );
}
