import { LoadingState } from '@/shared/data-states/LoadingState';

export default function OnboardingLoading() {
  return (
    <main className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
      <LoadingState message="Data is loading..." fullPage />
    </main>
  );
}
