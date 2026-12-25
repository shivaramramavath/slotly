import Link from 'next/link';

export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-screen max-w-lg flex-col items-center justify-center gap-4 px-6 text-center">
      <p className="font-mono text-xs uppercase tracking-widest text-zinc-400">404 · NOT FOUND</p>
      <h1 className="text-2xl font-semibold text-zinc-100">Page not found</h1>
      <p className="text-sm text-zinc-400">
        The page you requested does not exist or you do not have access to it.
      </p>
      <Link
        href="/"
        className="rounded-lg border border-white/15 bg-zinc-900 px-4 py-2 text-sm font-medium text-zinc-100 hover:border-white/30"
      >
        Back to home
      </Link>
    </main>
  );
}
