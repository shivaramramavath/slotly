'use client';

import * as React from 'react';
import { AlertTriangle, Check, CloudOff, Loader2 } from 'lucide-react';
import type { SyncStatus } from '@/stores/blueprint-store';
import { mapSyncStatus } from './header.types';

export function HeaderSyncStatus({
  syncStatus,
  pendingCount = 0,
  onRetrySync,
}: {
  syncStatus: SyncStatus;
  pendingCount?: number;
  onRetrySync?: () => void;
}) {
  const info = mapSyncStatus(syncStatus, pendingCount);

  return (
    <div
      role="status"
      aria-live="polite"
      className="flex shrink-0 items-center gap-1.5 text-[11px]"
    >
      {info.kind === 'saved' ? (
        <span className="inline-flex items-center gap-1 text-zinc-400">
          <Check className="h-3.5 w-3.5 text-emerald-400" />
          <span className="hidden min-[900px]:inline">Saved</span>
        </span>
      ) : info.kind === 'saving' ? (
        <span className="inline-flex items-center gap-1 text-zinc-300">
          <Loader2 className="h-3.5 w-3.5 animate-spin text-zinc-300" />
          <span className="hidden min-[900px]:inline">Saving</span>
        </span>
      ) : info.kind === 'offline' ? (
        <span
          title={`Offline · ${info.pendingCount} pending change(s)`}
          className="inline-flex items-center gap-1 text-amber-300"
        >
          <CloudOff className="h-3.5 w-3.5" />
          <span className="hidden min-[900px]:inline">
            Offline{info.pendingCount > 0 ? ` (${info.pendingCount})` : ''}
          </span>
        </span>
      ) : (
        <span className="inline-flex items-center gap-1.5 text-red-400">
          <AlertTriangle className="h-3.5 w-3.5" />
          <span className="hidden min-[900px]:inline">Sync failed</span>
          {onRetrySync ? (
            <button
              type="button"
              onClick={onRetrySync}
              className="rounded border border-red-400/40 px-1.5 py-0.5 text-[10px] font-medium text-red-200 hover:bg-red-500/20"
            >
              Retry
            </button>
          ) : null}
        </span>
      )}
    </div>
  );
}
