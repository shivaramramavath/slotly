'use client';

import { toast } from 'sonner';

export function notifySuccess(message: string, description?: string) {
  toast.success(message, description ? { description } : undefined);
}

export function notifyWarning(message: string, description?: string) {
  toast.warning(message, description ? { description } : undefined);
}

export function notifyError(message: string, requestId?: string) {
  toast.error(message, {
    description: requestId ? `Request ID: ${requestId}` : undefined,
  });
}

export function notifyUndo(message: string, onUndo: () => void) {
  toast(message, {
    action: {
      label: 'Undo',
      onClick: onUndo,
    },
  });
}
