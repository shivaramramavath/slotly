'use client';

import * as React from 'react';
import { AlertCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';

export function RouteErrorFallback({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <main className="mx-auto flex min-h-[60vh] max-w-lg flex-col items-center justify-center px-6 py-16 text-center">
      <AlertCircle className="h-10 w-10 text-red-400" aria-hidden="true" />
      <h1 className="mt-4 text-xl font-semibold text-zinc-100">Something went wrong</h1>
      <p className="mt-2 text-sm text-zinc-400">
        {error.message || 'An unexpected error occurred while loading this view.'}
      </p>
      {error.digest ? (
        <p className="mt-1 font-mono text-xs text-zinc-500">Digest: {error.digest}</p>
      ) : null}
      <div className="mt-6 flex gap-3">
        <Button variant="secondary" onClick={() => (window.location.href = '/')}>
          Go home
        </Button>
        <Button variant="primary" onClick={reset}>
          Try again
        </Button>
      </div>
    </main>
  );
}
