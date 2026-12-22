'use client';

import * as React from 'react';
import { AlertTriangle, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';

export interface DeleteConfirmDialogProps {
  open: boolean;
  targetLabels: string[];
  dependentChildCount: number;
  onCancel: () => void;
  onConfirm: () => void;
}

export function DeleteConfirmDialog({
  open,
  targetLabels,
  dependentChildCount,
  onCancel,
  onConfirm,
}: DeleteConfirmDialogProps) {
  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="delete-dialog-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
      onClick={onCancel}
    >
      <div
        className="w-full max-w-md rounded-xl border border-slotly-border bg-slotly-surface p-5 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-red-500/30 bg-red-500/10 text-red-400">
            <AlertTriangle className="h-4 w-4" />
          </div>
          <div className="space-y-1">
            <h2 id="delete-dialog-title" className="text-sm font-semibold text-slotly-textPrimary">
              Delete {targetLabels.length === 1 ? targetLabels[0] : `${targetLabels.length} nodes`}?
            </h2>
            <p className="text-xs text-slotly-textSecondary">
              This will remove {targetLabels.length} selected node
              {targetLabels.length === 1 ? '' : 's'} and{' '}
              <strong className="text-zinc-200">
                {dependentChildCount} dependent child node{dependentChildCount === 1 ? '' : 's'}
              </strong>{' '}
              along with their connections. You can undo this action with Ctrl+Z.
            </p>
          </div>
        </div>

        <div className="mt-5 flex items-center justify-end gap-2">
          <Button size="sm" variant="secondary" onClick={onCancel}>
            Cancel
          </Button>
          <Button size="sm" variant="danger" onClick={onConfirm}>
            <Trash2 className="h-3.5 w-3.5" />
            Delete
          </Button>
        </div>
      </div>
    </div>
  );
}
