'use client';

import * as React from 'react';
import Link from 'next/link';

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-slotly-bg text-zinc-100 antialiased">
        <main className="mx-auto flex min-h-screen max-w-lg flex-col items-center justify-center gap-4 px-6 text-center">
          <p className="font-mono text-xs uppercase tracking-widest text-zinc-400">
            APPLICATION ERROR
          </p>
          <h1 className="text-2xl font-semibold">Something went wrong</h1>
          <p className="text-sm text-zinc-400">
            {error.message || 'An unexpected error occurred.'}
            {error.digest ? ` (Ref: ${error.digest})` : ''}
          </p>
          <div className="flex gap-3">
            <button
              type="button"
              onClick={reset}
              className="rounded-lg bg-slotly-yellow px-4 py-2 text-sm font-medium text-zinc-950"
            >
              Try again
            </button>
            <Link
              href="/"
              className="rounded-lg border border-white/15 px-4 py-2 text-sm font-medium text-zinc-200"
            >
              Go home
            </Link>
          </div>
        </main>
      </body>
    </html>
  );
}
