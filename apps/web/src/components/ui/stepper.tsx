import { cn } from '@/lib/cn';
import { StatusChip, type StatusTone } from './status-chip';

export interface StepItem {
  id: string;
  title: string;
  status: 'not_started' | 'in_progress' | 'done' | 'error';
}

const STEP_MAP: Record<StepItem['status'], { label: string; tone: StatusTone }> = {
  not_started: { label: 'Not started', tone: 'neutral' },
  in_progress: { label: 'In progress', tone: 'info' },
  done: { label: 'Done', tone: 'success' },
  error: { label: 'Needs fix', tone: 'error' },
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
    <div className={cn('space-y-3', className)}>
      {eyebrow ? <p className="mono-label">{eyebrow}</p> : null}
      <ol className="space-y-2">
        {steps.map((step) => {
          const meta = STEP_MAP[step.status];
          return (
            <li
              key={step.id}
              className={cn(
                'flex items-center justify-between gap-3 rounded-lg border px-3 py-2.5 text-sm',
                step.status === 'in_progress'
                  ? 'border-white/20 bg-white/5 text-zinc-100'
                  : 'border-white/10 bg-slotly-surface/50 text-zinc-400',
              )}
            >
              <span className="font-medium">{step.title}</span>
              <StatusChip tone={meta.tone} label={meta.label} />
            </li>
          );
        })}
      </ol>
    </div>
  );
}
