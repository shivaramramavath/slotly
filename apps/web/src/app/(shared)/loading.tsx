import { LoadingState } from '@/shared/data-states/LoadingState';

export default function SharedLoading() {
  return (
    <main className="mx-auto max-w-5xl px-4 py-12 sm:px-6">
      <LoadingState message="Data is loading..." fullPage />
    </main>
  );
}
