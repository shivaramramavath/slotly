'use client';

import * as React from 'react';
import { AlertCircle, Check, ChevronDown, Lock } from 'lucide-react';
import type { WorkflowStepItem } from './header.types';

export function HeaderStepIndicator({
  workflow,
  onSelectStep,
}: {
  workflow: readonly WorkflowStepItem[];
  onSelectStep?: (stepKey: string) => void;
}) {
  const [menuOpen, setMenuOpen] = React.useState(false);

  const currentIdx = Math.max(
    0,
    workflow.findIndex((s) => s.status === 'current'),
  );
  const currentStep = workflow[currentIdx] ?? workflow[0];

  if (workflow.length === 0) return null;

  return (
    <div className="relative flex items-center justify-center">
      {/* Desktop (>= 1280px): 4-step indicator joined by thin lines */}
      <nav aria-label="Blueprint workflow steps" className="hidden xl:flex items-center">
        {workflow.map((step, idx) => {
          const isLocked = step.status === 'pending' && Boolean(step.lockedReason);
          const isError = step.status === 'error';
          const isDone = step.status === 'done';
          const isCurrent = step.status === 'current';

          return (
            <React.Fragment key={step.key}>
              <button
                type="button"
                disabled={isLocked}
                title={isLocked ? step.lockedReason : step.label}
                onClick={() => onSelectStep?.(step.key)}
                className={`group flex items-center gap-1.5 rounded-md px-1.5 py-1 text-xs transition focus:outline-none focus-visible:ring-2 focus-visible:ring-white/40 ${
                  isLocked ? 'cursor-not-allowed opacity-60' : 'hover:bg-white/5'
                }`}
              >
                <span
                  className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border text-[10px] font-semibold ${
                    isError
                      ? 'border-red-500/50 bg-red-500/15 text-red-400'
                      : isDone
                        ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-400'
                        : isCurrent
                          ? 'border-white/60 bg-white/10 text-white'
                          : 'border-white/15 bg-zinc-900 text-zinc-500'
                  }`}
                >
                  {isError ? (
                    <AlertCircle className="h-3 w-3" />
                  ) : isDone ? (
                    <Check className="h-3 w-3" />
                  ) : isLocked ? (
                    <Lock className="h-2.5 w-2.5" />
                  ) : (
                    idx + 1
                  )}
                </span>
                <span
                  className={
                    isError
                      ? 'font-medium text-red-300'
                      : isCurrent
                        ? 'font-medium text-zinc-100'
                        : isDone
                          ? 'text-zinc-300'
                          : 'text-zinc-500'
                  }
                >
                  {step.label}
                </span>
              </button>

              {idx < workflow.length - 1 ? (
                <span
                  aria-hidden="true"
                  className={`mx-1.5 h-px w-5 ${
                    isDone ? 'bg-emerald-500/40' : 'bg-white/15'
                  }`}
                />
              ) : null}
            </React.Fragment>
          );
        })}
      </nav>

      {/* Compact (< 1280px): Step X of N dropdown */}
      <div className="xl:hidden">
        <button
          type="button"
          aria-expanded={menuOpen}
          onClick={() => setMenuOpen((o) => !o)}
          className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-white/15 bg-zinc-950 px-2.5 text-xs text-zinc-200 hover:border-white/30 focus:outline-none focus-visible:ring-2 focus-visible:ring-white/40"
        >
          <span className="font-mono text-[11px] text-zinc-400">
            Step {currentIdx + 1} of {workflow.length}:
          </span>
          <span className="font-medium text-zinc-100">{currentStep?.label}</span>
          <ChevronDown className="h-3.5 w-3.5 text-zinc-400" />
        </button>

        {menuOpen ? (
          <div className="absolute left-1/2 top-10 z-50 w-56 -translate-x-1/2 rounded-xl border border-white/15 bg-[#0d0d10] p-1 shadow-2xl">
            {workflow.map((step, idx) => {
              const isLocked = step.status === 'pending' && Boolean(step.lockedReason);
              return (
                <button
                  key={step.key}
                  type="button"
                  disabled={isLocked}
                  title={isLocked ? step.lockedReason : step.label}
                  onClick={() => {
                    setMenuOpen(false);
                    onSelectStep?.(step.key);
                  }}
                  className="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-xs text-zinc-200 hover:bg-white/5 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <span>
                    {idx + 1}. {step.label}
                  </span>
                  {step.status === 'done' ? (
                    <Check className="h-3.5 w-3.5 text-emerald-400" />
                  ) : step.status === 'error' ? (
                    <AlertCircle className="h-3.5 w-3.5 text-red-400" />
                  ) : null}
                </button>
              );
            })}
          </div>
        ) : null}
      </div>
    </div>
  );
}
