import { LoadingState } from '@/shared/data-states/LoadingState';

export default function PublicLoading() {
  return (
    <main className="mx-auto max-w-md px-4 py-16">
      <LoadingState message="Loading..." fullPage />
    </main>
  );
}
