'use client';

export default function WidgetsError({ reset }: { error: Error; reset: () => void }) {
  return (
    <div className="flex items-center justify-between rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-xs text-red-200">
      <span>Unable to load widgets.</span>
      <button type="button" onClick={reset} className="underline">
        Retry
      </button>
    </div>
  );
}
