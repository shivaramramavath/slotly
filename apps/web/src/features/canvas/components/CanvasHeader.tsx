'use client';

import Link from 'next/link';
import { Check, BookmarkPlus, ShieldCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { StatusChip } from '@/components/ui/status-chip';
import { routes } from '@/config/routes';
import type { SyncStatus } from '@/stores/blueprint-store';

export interface WorkflowStepItem {
  key: string;
  label: string;
  status: 'done' | 'current' | 'pending';
}

export function CanvasHeader({
  projectId,
  projectName,
  projectStatus,
  workflow,
  syncStatus,
  onSaveTemplate,
  onValidate,
}: {
  projectId: string;
  projectName: string;
  projectStatus: string;
  workflow: WorkflowStepItem[];
  syncStatus: SyncStatus;
  onSaveTemplate: () => void;
  onValidate: () => void;
}) {
  return (
    <header className="border-b border-white/10 bg-[#09090b] px-4 py-2.5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Link href={routes.dashboard()} className="text-base font-bold tracking-tight text-white">
            slot<span className="text-yellow-400">ly</span>
          </Link>
          <span className="text-zinc-600">/</span>
          <div className="flex items-center gap-2 text-xs">
            <Link href={routes.projects()} className="text-zinc-400 hover:text-zinc-200">
              Projects
            </Link>
            <span className="text-zinc-600">/</span>
            <span className="font-medium text-zinc-100">{projectName}</span>
          </div>
          <StatusChip tone="info" label={`Project · ${projectStatus}`} />
        </div>

        <nav aria-label="Blueprint workflow steps" className="hidden items-center gap-2 lg:flex">
          {workflow.map((step, idx) => (
            <div key={step.key} className="flex items-center gap-1.5 text-xs">
              <span
                className={`flex h-5 w-5 items-center justify-center rounded-full border text-[10px] font-semibold ${
                  step.status === 'done'
                    ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-400'
                    : step.status === 'current'
                      ? 'border-sky-400/50 bg-sky-500/20 text-sky-300'
                      : 'border-white/15 bg-zinc-900 text-zinc-500'
                }`}
              >
                {step.status === 'done' ? <Check className="h-3 w-3" /> : idx + 1}
              </span>
              <span
                className={
                  step.status === 'current'
                    ? 'font-medium text-zinc-100'
                    : step.status === 'done'
                      ? 'text-zinc-300'
                      : 'text-zinc-500'
                }
              >
                {step.label}
              </span>
              {idx < workflow.length - 1 ? <span className="mx-1 text-zinc-700">·</span> : null}
            </div>
          ))}
        </nav>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center rounded-lg border border-white/15 bg-zinc-900 p-0.5 text-xs">
            <Link
              href={routes.project(projectId).blueprint()}
              className="rounded px-2.5 py-1 text-zinc-400 hover:text-zinc-200"
            >
              Guided
            </Link>
            <span className="rounded bg-zinc-800 px-2.5 py-1 font-medium text-zinc-100">
              Canvas
            </span>
          </div>
          <span className="hidden text-[11px] text-zinc-500 xl:inline">Same data as Guided</span>
          <span className="font-mono text-[11px] text-zinc-400">
            {syncStatus === 'Saved' ? 'Autosaved' : syncStatus}
          </span>
          <Button variant="secondary" size="sm" onClick={onSaveTemplate}>
            <BookmarkPlus className="mr-1.5 h-3.5 w-3.5" />
            Save as template
          </Button>
          <Button variant="primary" size="sm" onClick={onValidate}>
            <ShieldCheck className="mr-1.5 h-3.5 w-3.5" />
            Validate Blueprint
          </Button>
        </div>
      </div>
    </header>
  );
}
