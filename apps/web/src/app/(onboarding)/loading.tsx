import { LoadingState } from '@/shared/data-states/LoadingState';
import { WizardSkeleton } from '@/shared/ui/skeletons';

export default function OnboardingLoading() {
  return (
    <LoadingState message="Loading setup wizard...">
      <WizardSkeleton />
    </LoadingState>
  );
}
