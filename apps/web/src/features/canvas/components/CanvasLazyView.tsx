'use client';

import dynamic from 'next/dynamic';
import { CanvasSkeleton } from '@/shared/ui/skeletons';

export const CanvasLazyView = dynamic(
  () => import('./CanvasWorkspace').then((m) => m.CanvasWorkspace),
  {
    ssr: false,
    loading: () => <CanvasSkeleton />,
  },
);
