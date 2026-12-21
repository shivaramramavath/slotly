import { cn } from '@/lib/cn';

export const WORKFLOW_STAGES = [
  'Blueprint',
  'Validate',
  'Generate',
  'Compare',
  'Edit',
  'Publish',
] as const;

export type WorkflowStage = (typeof WORKFLOW_STAGES)[number];

export function WorkflowBar({
  currentStage,
  className,
}: {
  currentStage: WorkflowStage;
  className?: string;
}) {
  const activeIdx = WORKFLOW_STAGES.indexOf(currentStage);

  return (
    <nav
      aria-label="Timetable workflow"
      className={cn(
        'flex flex-wrap items-center gap-2 rounded-xl border border-white/10 bg-slotly-surface px-4 py-2.5',
        className,
      )}
    >
      {WORKFLOW_STAGES.map((stage, idx) => {
        const isCurrent = idx === activeIdx;
        const isDone = idx < activeIdx;
        return (
          <div key={stage} className="flex items-center gap-2">
            {idx > 0 ? <span className="text-zinc-600">/</span> : null}
            <span
              aria-current={isCurrent ? 'step' : undefined}
              className={cn(
                'rounded-md px-2.5 py-1 font-mono text-xs uppercase tracking-wider',
                isCurrent
                  ? 'border border-blue-500/40 bg-blue-500/15 text-blue-300'
                  : isDone
                    ? 'text-emerald-300'
                    : 'text-zinc-500',
              )}
            >
              {stage}
            </span>
          </div>
        );
      })}
    </nav>
  );
}
