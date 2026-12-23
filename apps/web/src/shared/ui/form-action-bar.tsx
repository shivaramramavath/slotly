'use client';

import * as React from 'react';
import { Button } from '@/components/ui/button';

export interface FormActionBarProps {
  statusText: string;
  primaryLabel: string;
  isSubmitting?: boolean;
  onCancel: () => void;
  secondaryLabel?: string;
  onSecondarySubmit?: () => void;
  onPrimarySubmit?: () => void;
}

export function FormActionBar({
  statusText,
  primaryLabel,
  isSubmitting = false,
  onCancel,
  secondaryLabel,
  onSecondarySubmit,
  onPrimarySubmit,
}: FormActionBarProps) {
  return (
    <div className="fixed inset-x-0 bottom-0 z-30 border-t border-white/12 bg-zinc-950/90 backdrop-blur-md">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
        <p className="text-xs text-zinc-400" aria-live="polite">
          {statusText}
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <Button type="button" variant="ghost" onClick={onCancel}>
            Cancel
          </Button>
          {secondaryLabel ? (
            <Button
              type="submit"
              variant="secondary"
              disabled={isSubmitting}
              onClick={onSecondarySubmit}
            >
              {secondaryLabel}
            </Button>
          ) : null}
          <Button
            type="submit"
            variant="primary"
            disabled={isSubmitting}
            onClick={onPrimarySubmit}
          >
            {isSubmitting ? 'Saving...' : primaryLabel}
          </Button>
        </div>
      </div>
    </div>
  );
}
