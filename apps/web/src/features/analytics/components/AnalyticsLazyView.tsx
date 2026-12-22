'use client';

import dynamic from 'next/dynamic';
import { CardSkeleton } from '@/shared/ui/skeletons';

export const AnalyticsLazyView = dynamic(
  () => import('./analytics-insights-view').then((m) => m.AnalyticsInsightsView),
  {
    ssr: false,
    loading: () => (
      <div className="mx-auto max-w-6xl space-y-4 px-4 py-8 sm:px-6">
        <CardSkeleton />
        <CardSkeleton />
      </div>
    ),
  },
);
