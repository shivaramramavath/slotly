'use client';

import * as React from 'react';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  Circle,
  Info,
  Minus,
  Plus,
} from 'lucide-react';
import { cn } from '@/shared/lib/cn';

export type SectionStatus = 'not_started' | 'complete' | 'warning' | 'error';

const STATUS_META: Record<
  SectionStatus,
  { label: string; badgeClass: string; Icon: React.ComponentType<{ className?: string }> }
> = {
  not_started: {
    label: 'Not started',
    badgeClass: 'border-white/15 bg-zinc-900 text-zinc-400',
    Icon: Circle,
  },
  complete: {
    label: 'Complete',
    badgeClass: 'border-emerald-500/35 bg-emerald-500/10 text-emerald-300',
    Icon: CheckCircle2,
  },
  warning: {
    label: 'Attention',
    badgeClass: 'border-amber-500/35 bg-amber-500/10 text-amber-300',
    Icon: AlertTriangle,
  },
  error: {
    label: 'Needs fix',
    badgeClass: 'border-red-500/35 bg-red-500/10 text-red-300',
    Icon: AlertCircle,
  },
};

export interface FormSectionProps {
  id: string;
  number: string;
  title: string;
  description?: string;
  status?: SectionStatus;
  footerHint?: string;
  defaultOpen?: boolean;
  children: React.ReactNode;
  className?: string;
}

export function FormSection({
  id,
  number,
  title,
  description,
  status = 'not_started',
  footerHint,
  defaultOpen = true,
  children,
  className,
}: FormSectionProps) {
  const [open, setOpen] = React.useState(defaultOpen);
  const meta = STATUS_META[status];
  const StatusIcon = meta.Icon;

  return (
    <section
      id={id}
      aria-labelledby={`${id}-heading`}
      className={cn(
        'scroll-mt-24 rounded-xl border border-white/12 bg-zinc-950/70 transition-colors',
        status === 'error' && 'border-red-500/35',
        className,
      )}
    >
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-white/10 px-6 py-4">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span className="font-mono text-[11px] font-medium uppercase tracking-wider text-zinc-400">
              {number}
            </span>
            <h2 id={`${id}-heading`} className="text-base font-semibold text-zinc-100">
              {title}
            </h2>
          </div>
          {description ? (
            <p className="mt-1 text-xs leading-relaxed text-zinc-400">{description}</p>
          ) : null}
        </div>
        <div className="flex items-center gap-2">
          <span
            className={cn(
              'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium',
              meta.badgeClass,
            )}
          >
            <StatusIcon className="h-3 w-3 shrink-0" />
            <span>{meta.label}</span>
          </span>
          <button
            type="button"
            aria-expanded={open}
            aria-label={`Toggle ${title}`}
            onClick={() => setOpen((v) => !v)}
            className="rounded-md p-1 text-zinc-400 hover:bg-white/5 hover:text-zinc-200 sm:hidden"
          >
            <ChevronDown className={cn('h-4 w-4 transition-transform', open && 'rotate-180')} />
          </button>
        </div>
      </div>

      {open ? <div className="space-y-5 p-6">{children}</div> : null}

      {open && footerHint ? (
        <div className="border-t border-white/10 px-6 py-3 text-xs text-zinc-400">
          {footerHint}
        </div>
      ) : null}
    </section>
  );
}

export function FormGrid({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return <div className={cn('grid grid-cols-1 gap-4 sm:grid-cols-12', className)}>{children}</div>;
}

const COL_SPAN: Record<number, string> = {
  3: 'sm:col-span-3',
  4: 'sm:col-span-4',
  5: 'sm:col-span-5',
  6: 'sm:col-span-6',
  7: 'sm:col-span-7',
  8: 'sm:col-span-8',
  9: 'sm:col-span-9',
  12: 'sm:col-span-12',
};

export function FormCol({
  span = 12,
  children,
  className,
}: {
  span?: 3 | 4 | 5 | 6 | 7 | 8 | 9 | 12;
  children: React.ReactNode;
  className?: string;
}) {
  return <div className={cn('col-span-1', COL_SPAN[span], className)}>{children}</div>;
}

export interface InlineActionInputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  adornment?: React.ReactNode;
  hasError?: boolean;
}

export const InlineActionInput = React.forwardRef<HTMLInputElement, InlineActionInputProps>(
  function InlineActionInput({ adornment, hasError, className, ...props }, ref) {
    return (
      <div className="relative flex items-center">
        <input
          ref={ref}
          {...props}
          className={cn(
            'h-10 w-full rounded-lg border bg-zinc-950/90 px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-500 transition-colors focus:outline-none focus:ring-2 disabled:cursor-not-allowed disabled:opacity-60',
            hasError
              ? 'border-red-500/60 focus:border-red-400 focus:ring-red-400/25'
              : 'border-white/15 focus:border-white/40 focus:ring-white/15',
            adornment ? 'pr-10' : '',
            className,
          )}
        />
        {adornment ? (
          <div className="absolute right-1.5 flex items-center">{adornment}</div>
        ) : null}
      </div>
    );
  },
);

export interface NumberStepperProps {
  id?: string;
  value: number | undefined;
  onChange: (next: number | undefined) => void;
  min?: number;
  max?: number;
  placeholder?: string;
  allowEmpty?: boolean;
  'aria-label'?: string;
}

export function NumberStepper({
  id,
  value,
  onChange,
  min = 0,
  max = 100,
  placeholder,
  allowEmpty = false,
  'aria-label': ariaLabel,
}: NumberStepperProps) {
  const num = typeof value === 'number' && !Number.isNaN(value) ? value : undefined;

  function step(delta: number) {
    const base = num ?? min;
    const next = Math.min(max, Math.max(min, base + delta));
    onChange(next);
  }

  return (
    <div className="flex h-10 items-center rounded-lg border border-white/15 bg-zinc-950/90 focus-within:border-white/40 focus-within:ring-2 focus-within:ring-white/15">
      <button
        type="button"
        aria-label={`Decrease ${ariaLabel ?? 'value'}`}
        onClick={() => step(-1)}
        disabled={num !== undefined && num <= min}
        className="flex h-full w-9 shrink-0 items-center justify-center border-r border-white/10 text-zinc-400 hover:bg-white/5 hover:text-zinc-100 disabled:opacity-40"
      >
        <Minus className="h-3.5 w-3.5" />
      </button>
      <input
        id={id}
        type="number"
        min={min}
        max={max}
        value={num ?? ''}
        placeholder={placeholder}
        aria-label={ariaLabel}
        onChange={(e) => {
          const raw = e.target.value;
          if (raw === '' && allowEmpty) {
            onChange(undefined);
            return;
          }
          const parsed = Number(raw);
          if (!Number.isNaN(parsed)) onChange(parsed);
        }}
        className="h-full w-full bg-transparent px-2 text-center text-sm text-zinc-100 placeholder:text-zinc-500 focus:outline-none"
      />
      <button
        type="button"
        aria-label={`Increase ${ariaLabel ?? 'value'}`}
        onClick={() => step(1)}
        disabled={num !== undefined && num >= max}
        className="flex h-full w-9 shrink-0 items-center justify-center border-l border-white/10 text-zinc-400 hover:bg-white/5 hover:text-zinc-100 disabled:opacity-40"
      >
        <Plus className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}

export interface StatusBannerProps {
  tone: 'error' | 'warning' | 'info';
  title?: string;
  message: string;
  requestId?: string;
  onRetry?: () => void;
  children?: React.ReactNode;
}

export function StatusBanner({
  tone,
  title,
  message,
  requestId,
  onRetry,
  children,
}: StatusBannerProps) {
  const styles =
    tone === 'error'
      ? 'border-red-500/40 bg-red-500/10 text-red-200'
      : tone === 'warning'
        ? 'border-amber-500/35 bg-amber-500/10 text-amber-200'
        : 'border-white/15 bg-zinc-900/80 text-zinc-200';
  const Icon = tone === 'error' ? AlertCircle : tone === 'warning' ? AlertTriangle : Info;

  return (
    <div role={tone === 'error' ? 'alert' : 'status'} className={cn('rounded-lg border px-4 py-3 text-xs', styles)}>
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <Icon className="mt-0.5 h-4 w-4 shrink-0" />
          <div className="space-y-1">
            {title ? <p className="font-semibold">{title}</p> : null}
            <p className="leading-relaxed">{message}</p>
            {requestId ? (
              <p className="font-mono text-[11px] opacity-80">Request ID: {requestId}</p>
            ) : null}
            {children}
          </div>
        </div>
        {onRetry ? (
          <button
            type="button"
            onClick={onRetry}
            className="shrink-0 rounded border border-current/30 px-2.5 py-1 text-[11px] font-medium hover:bg-white/10"
          >
            Retry
          </button>
        ) : null}
      </div>
    </div>
  );
}
