import * as React from 'react';
import { HydrationBoundary, dehydrate } from '@tanstack/react-query';
import { dashboardKeys } from '@/features/dashboard/api/dashboard.api';
import { DashboardView } from '@/features/dashboard/components/dashboard-view';
import { createServerQueryClient, serverApiFetch } from '@/shared/api/server-fetch';
import { CardSkeleton, StatCardSkeleton } from '@/shared/ui/skeletons';

export const dynamic = 'force-dynamic';

async function DashboardHydrated() {
  const queryClient = createServerQueryClient();

  await Promise.all([
    queryClient.prefetchQuery({
      queryKey: dashboardKeys.me,
      queryFn: () => serverApiFetch('/me'),
    }),
    queryClient.prefetchQuery({
      queryKey: dashboardKeys.wizard,
      queryFn: () => serverApiFetch('/setup/wizard'),
    }),
    queryClient.prefetchQuery({
      queryKey: dashboardKeys.summary,
      queryFn: () => serverApiFetch('/analytics/dashboard'),
    }),
    queryClient.prefetchQuery({
      queryKey: dashboardKeys.activeRuns,
      queryFn: () => serverApiFetch('/generation-runs/active'),
    }),
  ]);

  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
      <DashboardView />
    </HydrationBoundary>
  );
}

export default function DashboardPage() {
  return (
    <React.Suspense
      fallback={
        <div className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6">
          <div className="grid gap-4 sm:grid-cols-4">
            <StatCardSkeleton />
            <StatCardSkeleton />
            <StatCardSkeleton />
            <StatCardSkeleton />
          </div>
          <CardSkeleton />
        </div>
      }
    >
      <DashboardHydrated />
    </React.Suspense>
  );
}
