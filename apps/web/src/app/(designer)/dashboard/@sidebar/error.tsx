'use client';

export default function SidebarError({ reset }: { error: Error; reset: () => void }) {
  return (
    <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-xs text-red-200">
      <p>Unable to load quick actions.</p>
      <button type="button" onClick={reset} className="mt-1 underline">
        Retry
      </button>
    </div>
  );
}
