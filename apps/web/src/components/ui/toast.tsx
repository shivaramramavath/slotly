'use client';

import * as React from 'react';
import { X } from 'lucide-react';
import { cn } from '@/shared/lib/cn';

export interface ToastMessage {
  id: string;
  title: string;
  tone?: 'info' | 'success' | 'warning' | 'error';
}

interface ToastContextValue {
  pushToast: (title: string, tone?: ToastMessage['tone']) => void;
}

const ToastContext = React.createContext<ToastContextValue | null>(null);

export function useToast(): ToastContextValue {
  const ctx = React.useContext(ToastContext);
  if (!ctx) {
    throw new Error('useToast must be used within ToastProvider');
  }
  return ctx;
}

const TONE_BORDER: Record<NonNullable<ToastMessage['tone']>, string> = {
  info: 'border-blue-500/40',
  success: 'border-emerald-500/40',
  warning: 'border-amber-500/40',
  error: 'border-red-500/40',
};

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = React.useState<ToastMessage[]>([]);

  const pushToast = React.useCallback(
    (title: string, tone: ToastMessage['tone'] = 'info') => {
      const id = `toast_${crypto.randomUUID()}`;
      setToasts((prev) => [...prev, { id, title, tone }]);
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 3500);
    },
    [],
  );

  return (
    <ToastContext.Provider value={{ pushToast }}>
      {children}
      <div
        aria-live="polite"
        className="fixed bottom-4 right-4 z-50 flex flex-col gap-2"
      >
        {toasts.map((t) => (
          <div
            key={t.id}
            className={cn(
              'flex items-center gap-3 rounded-lg border bg-slotly-surface px-4 py-2.5 text-sm text-zinc-100 shadow-lg',
              TONE_BORDER[t.tone ?? 'info'],
            )}
          >
            <span>{t.title}</span>
            <button
              type="button"
              aria-label="Dismiss notification"
              onClick={() => setToasts((prev) => prev.filter((x) => x.id !== t.id))}
              className="text-zinc-400 hover:text-zinc-100"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}
