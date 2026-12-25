'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import type { MeResponse, Role } from '@slotly/contracts';
import { useQuery } from '@tanstack/react-query';
import { ApiClientError, apiFetch } from '@/shared/api/api-client';
import { routes } from '@/config/routes';

export function RoleGroupGuard({
  allowedRoles,
  children,
}: {
  allowedRoles: readonly Role[];
  children: React.ReactNode;
}) {
  const router = useRouter();
  const meQuery = useQuery({
    queryKey: ['auth', 'me'],
    queryFn: () => apiFetch<MeResponse>('/me'),
    retry: false,
  });

  React.useEffect(() => {
    if (meQuery.isError) {
      const err = meQuery.error;
      // Only redirect on confirmed terminal auth errors, never on network/5xx
      if (err instanceof ApiClientError && (err.status === 401 || err.status === 403)) {
        router.replace(routes.login());
      }
      return;
    }
    const role = meQuery.data?.activeRole;
    if (role && !allowedRoles.includes(role)) {
      router.replace(routes.home());
    }
  }, [allowedRoles, meQuery.data, meQuery.error, meQuery.isError, router]);

  return <>{children}</>;
}
