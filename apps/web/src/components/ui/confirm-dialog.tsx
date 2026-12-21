'use client';

import * as React from 'react';
import { Button } from './button';
import { FormField, inputClassName } from './form-field';

export interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  requireTypedConfirmation?: string;
  destructive?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  requireTypedConfirmation,
  destructive = false,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  const [typed, setTyped] = React.useState('');

  React.useEffect(() => {
    if (!open) setTyped('');
  }, [open]);

  if (!open) return null;

  const canConfirm =
    !requireTypedConfirmation || typed.trim() === requireTypedConfirmation;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-dialog-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
    >
      <div className="w-full max-w-md rounded-xl border border-white/15 bg-slotly-surface p-6 shadow-2xl">
        <h2 id="confirm-dialog-title" className="text-lg font-semibold text-zinc-100">
          {title}
        </h2>
        <p className="mt-2 text-sm text-zinc-400">{description}</p>

        {requireTypedConfirmation ? (
          <div className="mt-4">
            <FormField
              id="typed-confirm-input"
              label={`Type "${requireTypedConfirmation}" to confirm`}
            >
              <input
                id="typed-confirm-input"
                value={typed}
                onChange={(e) => setTyped(e.target.value)}
                placeholder={requireTypedConfirmation}
                className={inputClassName}
              />
            </FormField>
          </div>
        ) : null}

        <div className="mt-6 flex justify-end gap-2.5">
          <Button variant="secondary" onClick={onCancel}>
            {cancelLabel}
          </Button>
          <Button
            variant={destructive ? 'danger' : 'primary'}
            disabled={!canConfirm}
            onClick={onConfirm}
          >
            {confirmLabel}
          </Button>
        </div>
      </div>
    </div>
  );
}
