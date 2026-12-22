import { LoadingState } from '@/shared/data-states/LoadingState';
import { CanvasSkeleton } from '@/shared/ui/skeletons';

export default function CanvasLoading() {
  return (
    <LoadingState message="Loading blueprint canvas...">
      <CanvasSkeleton />
    </LoadingState>
  );
}
