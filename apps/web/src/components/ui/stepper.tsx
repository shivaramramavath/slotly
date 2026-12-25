import * as React from 'react';
import { Check, Lock } from 'lucide-react';
import { cn } from '@/shared/lib/cn';
import { StatusChip, type StatusIcon, type StatusTone } from './status-chip';

export interface StepItem {
  id: string;
  stepNumber?: number;
  title: string;
  description?: string;
  status: 'not_started' | 'in_progress' | 'done' | 'error' | 'locked';
  lockedReason?: string;
  active?: boolean;
  onClick?: () => void;
}

const STEP_MAP: Record<
  StepItem['status'],
  { label: string; tone: StatusTone; icon: StatusIcon }
> = {
  not_started: { label: 'Not started', tone: 'neutral', icon: 'hollow' },
  in_progress: { label: 'In progress', tone: 'info', icon: 'dot' },
  done: { label: 'Done', tone: 'success', icon: 'check' },
  error: { label: 'Needs fix', tone: 'error', icon: 'alert' },
  locked: { label: 'Locked', tone: 'neutral', icon: 'lock' },
};

export function Stepper({
  eyebrow,
  steps,
  className,
}: {
  eyebrow?: string;
  steps: StepItem[];
  className?: string;
}) {
  return (
    <nav aria-label="Setup steps" className={cn('space-y-3', className)}>
      {eyebrow ? <p className="mono-label text-zinc-300">{eyebrow}</p> : null}
      <ol className="space-y-2">
        {steps.map((step, index) => {
          const meta = STEP_MAP[step.status];
          const num = step.stepNumber ?? index + 1;
          const isLocked = step.status === 'locked';
          const isClickable = Boolean(step.onClick) && !isLocked;

          const content = (
            <div className="flex w-full items-start justify-between gap-2.5">
              <div className="flex min-w-0 items-start gap-2.5">
                <span
                  aria-hidden="true"
                  className={cn(
                    'mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border font-mono text-[11px]',
                    step.status === 'done'
                      ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                      : step.active || step.status === 'in_progress'
                        ? 'border-slotly-yellow/60 bg-slotly-yellow/10 text-slotly-yellow'
                        : 'border-white/15 bg-white/5 text-zinc-400',
                  )}
                >
                  {step.status === 'done' ? (
                    <Check className="h-3 w-3" />
                  ) : isLocked ? (
                    <Lock className="h-2.5 w-2.5" />
                  ) : (
                    num
                  )}
                </span>
                <div className="min-w-0">
                  <div className="truncate font-medium text-zinc-100">{step.title}</div>
                  {step.description ? (
                    <p className="mt-0.5 line-clamp-1 text-xs text-zinc-400">{step.description}</p>
                  ) : null}
                </div>
              </div>
              <StatusChip tone={meta.tone} icon={meta.icon} label={meta.label} />
            </div>
          );

          const cardClass = cn(
            'w-full min-h-[68px] rounded-xl border px-3 py-3 text-left text-sm transition-colors',
            step.active || step.status === 'in_progress'
              ? 'border-white/25 bg-white/[0.06] text-zinc-100'
              : isLocked
                ? 'border-white/10 bg-slotly-surface/30 text-zinc-500 opacity-75 cursor-not-allowed'
                : 'border-white/10 bg-slotly-surface/50 text-zinc-300 hover:border-white/20',
          );

          return (
            <li key={step.id}>
              {isClickable ? (
                <button
                  type="button"
                  onClick={step.onClick}
                  aria-current={step.active ? 'step' : undefined}
                  className={cn(
                    cardClass,
                    'cursor-pointer focus:outline-none focus:ring-2 focus:ring-yellow-400/40',
                  )}
                >
                  {content}
                </button>
              ) : (
                <div
                  aria-disabled={isLocked ? 'true' : undefined}
                  aria-current={step.active ? 'step' : undefined}
                  title={isLocked ? (step.lockedReason ?? 'Complete previous steps to unlock') : undefined}
                  className={cardClass}
                >
                  {content}
                </div>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
