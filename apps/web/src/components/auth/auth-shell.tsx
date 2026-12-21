import Link from 'next/link';
import * as React from 'react';

export function AuthShell({
  rightAction,
  children,
}: {
  rightAction?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-screen flex flex-col">
      <header className="mx-auto flex h-16 w-full max-w-7xl items-center justify-between px-6">
        <Link href="/" className="text-lg font-bold tracking-tight text-white">
          slot<span className="text-slotly-yellow">ly</span>
        </Link>
        {rightAction ? <div className="text-xs text-zinc-400">{rightAction}</div> : null}
      </header>
      <main className="flex flex-1 items-center justify-center px-4 py-10">{children}</main>
    </div>
  );
}
