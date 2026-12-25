import * as React from 'react';
import Link from 'next/link';
import { cn } from '@/shared/lib/cn';

export const WORKFLOW_STAGES = [
  'Blueprint',
  'Validate',
  'Generate',
  'Compare',
  'Edit',
  'Publish',
] as const;

export type WorkflowStage = (typeof WORKFLOW_STAGES)[number];

const STAGE_PATHS: Record<WorkflowStage, (id: string) => string> = {
  Blueprint: (id) => `/projects/${id}/canvas`,
  Validate: (id) => `/projects/${id}/validate`,
  Generate: (id) => `/projects/${id}/generate`,
  Compare: (id) => `/projects/${id}/compare`,
  Edit: (id) => `/projects/${id}/edit`,
  Publish: (id) => `/projects/${id}/versions`,
};

export function WorkflowBar({
  currentStage,
  projectId,
  className,
}: {
  currentStage: WorkflowStage;
  projectId?: string;
  className?: string;
}) {
  const activeIdx = WORKFLOW_STAGES.indexOf(currentStage);

  return (
    <nav
      aria-label="Timetable workflow"
      className={cn(
        'grid grid-cols-3 gap-2 border-y border-white/10 py-2.5 sm:grid-cols-6',
        className,
      )}
    >
      {WORKFLOW_STAGES.map((stage, idx) => {
        const isCurrent = idx === activeIdx;
        const isDone = idx < activeIdx;
        const label = `${idx + 1} · ${stage.toUpperCase()}`;
        const pillClass = cn(
          'block whitespace-nowrap rounded-md px-2 py-1 text-center font-mono text-[11px] tracking-wider transition-colors',
          isCurrent
            ? 'bg-white/10 font-semibold text-zinc-100 ring-1 ring-white/20'
            : isDone
              ? 'text-emerald-300/90 hover:text-emerald-200'
              : 'text-zinc-500 hover:text-zinc-300',
        );

        return projectId ? (
          <Link
            key={stage}
            href={STAGE_PATHS[stage](projectId)}
            aria-current={isCurrent ? 'step' : undefined}
            className={pillClass}
          >
            {label}
          </Link>
        ) : (
          <span
            key={stage}
            aria-current={isCurrent ? 'step' : undefined}
            className={pillClass}
          >
            {label}
          </span>
        );
      })}
    </nav>
  );
}
