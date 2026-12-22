'use client';

import { AlertCircle, CheckCircle2, CloudOff, Loader2 } from 'lucide-react';

export type AutosaveState = 'idle' | 'saving' | 'saved' | 'offline' | 'error';

export function WizardAutosaveIndicator({
  state,
  onRetry,
}: {
  state: AutosaveState;
  onRetry?: () => void;
}) {
  if (state === 'saving') {
    return (
      <div
        role="status"
        aria-live="polite"
        className="flex items-center gap-2 text-xs text-zinc-300"
      >
        <Loader2 className="h-3.5 w-3.5 animate-spin text-slotly-yellow" aria-hidden="true" />
        <span>Saving draft...</span>
      </div>
    );
  }
  if (state === 'saved') {
    return (
      <div
        role="status"
        aria-live="polite"
        className="flex items-center gap-2 text-xs text-emerald-400"
      >
        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
        <span>Saved just now. Leave any time and continue later.</span>
      </div>
    );
  }
  if (state === 'offline') {
    return (
      <div
        role="status"
        aria-live="polite"
        className="flex items-center gap-2 text-xs text-amber-300"
      >
        <CloudOff className="h-3.5 w-3.5" aria-hidden="true" />
        <span>Offline — draft queued and will sync automatically.</span>
      </div>
    );
  }
  if (state === 'error') {
    return (
      <div
        role="alert"
        className="flex items-center justify-between gap-2 text-xs text-red-400"
      >
        <span className="inline-flex items-center gap-1.5">
          <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>Could not save, retrying</span>
        </span>
        {onRetry ? (
          <button
            type="button"
            onClick={onRetry}
            className="underline hover:text-red-300"
          >
            Retry now
          </button>
        ) : null}
      </div>
    );
  }
  return (
    <p className="text-xs text-zinc-400">
      Changes are saved automatically as a draft.
    </p>
  );
}
