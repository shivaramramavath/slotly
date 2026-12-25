import * as React from 'react';
import { cn } from '@/shared/lib/cn';

export interface FormFieldProps {
  id: string;
  label: string;
  required?: boolean;
  optional?: boolean;
  hint?: string;
  error?: string;
  valid?: boolean;
  children: React.ReactNode;
  className?: string;
}

export function FormField({
  id,
  label,
  required,
  optional,
  hint,
  error,
  valid,
  children,
  className,
}: FormFieldProps) {
  return (
    <div className={cn('space-y-1.5', className)}>
      <label htmlFor={id} className="block font-mono text-xs uppercase tracking-wider text-zinc-300">
        {label}
        {required ? (
          <>
            <span className="ml-1 text-slotly-yellow" aria-hidden="true">
              *
            </span>
            <span className="sr-only"> (required)</span>
          </>
        ) : null}
        {optional ? <span className="ml-1.5 text-[11px] text-zinc-400">· OPTIONAL</span> : null}
      </label>
      {children}
      {error ? (
        <p id={`${id}-error`} role="alert" className="text-xs text-red-400">
          {error}
        </p>
      ) : hint ? (
        <p
          id={`${id}-hint`}
          className={cn('text-xs', valid ? 'text-emerald-400' : 'text-zinc-400')}
        >
          {hint}
        </p>
      ) : null}
    </div>
  );
}

export const inputClassName =
  'h-10 w-full rounded-lg border border-white/15 bg-zinc-950/80 px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-500 transition-colors focus:border-yellow-400/70 focus:outline-none focus:ring-2 focus:ring-yellow-400/30 disabled:cursor-not-allowed disabled:opacity-60';

export const textareaClassName =
  'w-full rounded-lg border border-white/15 bg-zinc-950/80 px-3 py-2.5 text-sm text-zinc-100 placeholder:text-zinc-500 transition-colors focus:border-yellow-400/70 focus:outline-none focus:ring-2 focus:ring-yellow-400/30 disabled:cursor-not-allowed disabled:opacity-60';
