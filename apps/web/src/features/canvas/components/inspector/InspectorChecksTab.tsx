'use client';

import * as React from 'react';
import Link from 'next/link';
import { CheckCircle2, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { routes } from '@/config/routes';
import { pluralize } from '../../model/formatters';
import type { BlueprintCheckItem } from '../../model/inspector-models';
import type { ResourceSubTab } from '../../model/resource-picker';
import type { InspectorTab } from '../RightInspector';

export interface InspectorChecksTabProps {
  projectId: string;
  blockingChecks: BlueprintCheckItem[];
  warningChecks: BlueprintCheckItem[];
  onRecheck: () => void;
  onFix: (tab: InspectorTab, subTab?: ResourceSubTab) => void;
}

export function InspectorChecksTab({
  projectId,
  blockingChecks,
  warningChecks,
  onRecheck,
  onFix,
}: InspectorChecksTabProps) {
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2.5">
      <div className="flex shrink-0 items-center justify-between gap-2">
        <div className="text-[11px] text-zinc-400">
          Blocking: <strong className="text-red-400">{blockingChecks.length}</strong> · Warnings:{' '}
          <strong className="text-amber-400">{warningChecks.length}</strong>
        </div>
        <button
          type="button"
          onClick={onRecheck}
          className="inline-flex items-center gap-1 rounded border border-white/15 px-2 py-1 text-[10px] text-zinc-300 hover:border-white/30 hover:text-white"
        >
          <RefreshCw className="h-3 w-3" />
          Re-check
        </button>
      </div>

      <div className="min-h-0 flex-1 space-y-2 overflow-y-auto pr-0.5">
        {blockingChecks.length === 0 && warningChecks.length === 0 ? (
          <div className="flex items-center gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-300">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>Ready to generate — no blocking issues or warnings.</span>
          </div>
        ) : null}

        {blockingChecks.length === 0 && warningChecks.length > 0 ? (
          <div className="flex items-center gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-2.5 text-[11px] text-emerald-300">
            <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
            <span>Ready to generate (with {pluralize(warningChecks.length, 'warning')}).</span>
          </div>
        ) : null}

        {blockingChecks.length > 0 ? (
          <div className="space-y-1.5">
            <span className="mono-label block text-[10px] text-red-400">
              BLOCKING ({blockingChecks.length})
            </span>
            {blockingChecks.map((chk) => (
              <div
                key={chk.id}
                className="flex items-start justify-between gap-2 rounded-lg border border-red-500/30 bg-red-500/10 p-2.5 text-[11px]"
              >
                <div className="min-w-0 space-y-0.5">
                  <div className="font-medium text-red-200">{chk.title}</div>
                  <div className="text-red-300/80">{chk.detail}</div>
                  <div className="font-mono text-[10px] text-red-300/60">{chk.targetLabel}</div>
                </div>
                <button
                  type="button"
                  onClick={() => onFix(chk.fixTarget.tab, chk.fixTarget.subTab)}
                  className="shrink-0 rounded border border-red-400/40 px-2 py-1 text-[10px] font-medium text-red-200 hover:bg-red-500/20"
                >
                  Fix
                </button>
              </div>
            ))}
          </div>
        ) : null}

        {warningChecks.length > 0 ? (
          <div className="space-y-1.5">
            <span className="mono-label block text-[10px] text-amber-400">
              WARNINGS ({warningChecks.length})
            </span>
            {warningChecks.map((chk) => (
              <div
                key={chk.id}
                className="flex items-start justify-between gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 p-2.5 text-[11px]"
              >
                <div className="min-w-0 space-y-0.5">
                  <div className="font-medium text-amber-200">{chk.title}</div>
                  <div className="text-amber-300/80">{chk.detail}</div>
                  <div className="font-mono text-[10px] text-amber-300/60">{chk.targetLabel}</div>
                </div>
                <button
                  type="button"
                  onClick={() => onFix(chk.fixTarget.tab, chk.fixTarget.subTab)}
                  className="shrink-0 rounded border border-amber-400/40 px-2 py-1 text-[10px] font-medium text-amber-200 hover:bg-amber-500/20"
                >
                  Fix
                </button>
              </div>
            ))}
          </div>
        ) : null}
      </div>

      <Link href={routes.project(projectId).validate()} className="block shrink-0">
        <Button variant="secondary" size="sm" className="w-full">
          Open full validation
        </Button>
      </Link>
    </div>
  );
}
