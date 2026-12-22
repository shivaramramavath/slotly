'use client';

import * as React from 'react';
import Link from 'next/link';
import type { BlueprintDocumentState } from '@slotly/ops';
import {
  AlertTriangle,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Sliders,
  Sparkles,
  Wrench,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { routes } from '@/config/routes';
import type { AiProposalState } from '@/stores/blueprint-store';
import type { CanvasGraphNode } from '../api/canvas.api';

export type InspectorTab = 'General' | 'Resources' | 'Constraints' | 'Checks' | 'AI';

export function RightInspector({
  projectId,
  collapsed,
  activeTab,
  selectedNode,
  state,
  issueCount,
  proposal,
  aiAvailable,
  aiInput,
  aiBusy,
  aiError,
  onToggleCollapse,
  onSelectTab,
  onAiInputChange,
  onAiPrompt,
  onAiAccept,
  onAiReject,
}: {
  projectId: string;
  collapsed: boolean;
  activeTab: InspectorTab;
  selectedNode: CanvasGraphNode | null;
  state: BlueprintDocumentState;
  issueCount: number;
  proposal: AiProposalState | null;
  aiAvailable: boolean;
  aiInput: string;
  aiBusy: boolean;
  aiError: string | null;
  onToggleCollapse: () => void;
  onSelectTab: (tab: InspectorTab) => void;
  onAiInputChange: (v: string) => void;
  onAiPrompt: () => void;
  onAiAccept: () => void;
  onAiReject: () => void;
}) {
  const tabs: Array<{ id: InspectorTab; label: string; icon: React.ReactNode; badge?: number }> = [
    { id: 'General', label: 'General', icon: <Wrench className="h-4 w-4" /> },
    { id: 'Resources', label: 'Resources', icon: <BookOpen className="h-4 w-4" /> },
    { id: 'Constraints', label: 'Constraints', icon: <Sliders className="h-4 w-4" /> },
    { id: 'Checks', label: 'Checks', icon: <AlertTriangle className="h-4 w-4" />, badge: issueCount },
    { id: 'AI', label: 'Slotly AI', icon: <Sparkles className="h-4 w-4 text-yellow-400" /> },
  ];

  if (collapsed) {
    return (
      <aside
        aria-label="Collapsed inspector rail"
        className="flex w-12 shrink-0 flex-col items-center gap-2 border-l border-white/10 bg-[#0b0b0e] py-3"
      >
        <button
          type="button"
          title="Expand inspector"
          onClick={onToggleCollapse}
          className="rounded p-1.5 text-zinc-400 hover:bg-white/10 hover:text-white"
        >
          <ChevronLeft className="h-4 w-4" />
        </button>
        <span className="h-px w-6 bg-white/10" />
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            title={t.label}
            onClick={() => {
              onSelectTab(t.id);
              onToggleCollapse();
            }}
            className="relative rounded p-2 text-zinc-400 hover:bg-white/10 hover:text-white"
          >
            {t.icon}
            {t.badge ? (
              <span className="absolute -right-0.5 -top-0.5 rounded-full bg-amber-500 px-1 font-mono text-[9px] font-bold text-black">
                {t.badge}
              </span>
            ) : null}
          </button>
        ))}
      </aside>
    );
  }

  return (
    <aside
      aria-label="Node inspector"
      className="flex w-80 shrink-0 flex-col border-l border-white/10 bg-[#0b0b0e]"
    >
      <div className="flex items-center justify-between border-b border-white/10 px-3 py-2.5">
        <div className="min-w-0">
          <p className="mono-label text-[10px] text-zinc-500">
            {selectedNode ? selectedNode.level : 'INSPECTOR'}
          </p>
          <p className="truncate text-xs font-semibold text-zinc-100">
            {selectedNode ? selectedNode.label : 'Select a node'}
          </p>
        </div>
        <button
          type="button"
          title="Collapse inspector"
          onClick={onToggleCollapse}
          className="rounded p-1 text-zinc-400 hover:bg-white/10 hover:text-white"
        >
          <ChevronRight className="h-4 w-4" />
        </button>
      </div>

      <div className="flex border-b border-white/10 px-2">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => onSelectTab(t.id)}
            className={`relative px-2 py-2 text-[11px] font-medium transition ${
              activeTab === t.id
                ? 'border-b-2 border-yellow-400 text-zinc-100'
                : 'text-zinc-500 hover:text-zinc-300'
            }`}
          >
            {t.id === 'AI' ? 'AI' : t.label}
            {t.badge ? (
              <span className="ml-1 rounded bg-amber-500/20 px-1 font-mono text-[9px] text-amber-300">
                {t.badge}
              </span>
            ) : null}
          </button>
        ))}
      </div>

      <div className="flex-1 space-y-3 overflow-y-auto p-3 text-xs">
        {activeTab === 'General' && (
          <div className="space-y-2 text-zinc-300">
            <div>
              <span className="mono-label text-[10px] text-zinc-500">SUMMARY</span>
              <p className="mt-0.5">{selectedNode?.summary ?? 'No node selected.'}</p>
            </div>
            <div>
              <span className="mono-label text-[10px] text-zinc-500">ACADEMIC SCOPE</span>
              <p className="mt-0.5 text-zinc-400">
                {state.scope.academicYear} · {state.scope.term} · {state.scope.semester}
              </p>
            </div>
          </div>
        )}

        {activeTab === 'Resources' && (
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="mono-label text-[10px] text-zinc-500">
                SUBJECTS ({state.subjects.length})
              </span>
              <Link
                href={routes.project(projectId).blueprint()}
                className="text-[11px] text-yellow-400 hover:underline"
              >
                Edit in Guided
              </Link>
            </div>
            {state.subjects.length === 0 ? (
              <p className="text-zinc-500">No subjects added yet.</p>
            ) : (
              state.subjects.map((sub) => (
                <div
                  key={sub.subjectId}
                  className="rounded-lg border border-white/10 bg-zinc-950 p-2"
                >
                  <div className="font-medium text-zinc-200">
                    {sub.code} · {sub.name}
                  </div>
                  <div className="text-[11px] text-zinc-500">
                    {sub.periodsPerWeek} periods/wk ·{' '}
                    {sub.assignedFacultyId ? 'Faculty assigned' : 'Unassigned'}
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {activeTab === 'Constraints' && (
          <div className="space-y-2">
            <span className="mono-label text-[10px] text-zinc-500">PROJECT OVERRIDES</span>
            {Object.entries(state.advanced).map(([k, v]) => (
              <div
                key={k}
                className="flex items-center justify-between rounded border border-white/10 bg-zinc-950 px-2.5 py-1.5"
              >
                <span className="text-zinc-400">{k}</span>
                <span className="font-mono text-zinc-200">{String(v)}</span>
              </div>
            ))}
          </div>
        )}

        {activeTab === 'Checks' && (
          <div className="space-y-2">
            {selectedNode ? (
              <p className="text-zinc-400">
                Blocking: <strong className="text-red-400">{selectedNode.blockingCount}</strong> ·
                Warnings: <strong className="text-amber-400">{selectedNode.warningCount}</strong>
              </p>
            ) : null}
            <Link href={routes.project(projectId).validate()} className="block">
              <Button variant="secondary" size="sm" className="w-full">
                Open full validation
              </Button>
            </Link>
          </div>
        )}

        {activeTab === 'AI' && (
          <div className="space-y-3">
            {!aiAvailable ? (
              <p className="text-zinc-500">Slotly AI is not configured on this environment.</p>
            ) : (
              <>
                <textarea
                  rows={3}
                  value={aiInput}
                  onChange={(e) => onAiInputChange(e.target.value)}
                  className="w-full rounded-lg border border-white/15 bg-zinc-950 p-2 text-xs text-zinc-100 focus:border-yellow-400/60 focus:outline-none"
                />
                <Button variant="primary" size="sm" className="w-full" disabled={aiBusy} onClick={onAiPrompt}>
                  {aiBusy ? 'Thinking...' : 'Propose changes'}
                </Button>
                {aiError ? <p className="text-red-400">{aiError}</p> : null}
                {proposal ? (
                  <div className="space-y-2 rounded-lg border border-yellow-400/40 bg-yellow-400/10 p-2.5">
                    <p className="font-medium text-zinc-100">{proposal.summary}</p>
                    <div className="flex gap-2">
                      <Button variant="primary" size="sm" onClick={onAiAccept}>
                        Accept
                      </Button>
                      <Button variant="secondary" size="sm" onClick={onAiReject}>
                        Reject
                      </Button>
                    </div>
                  </div>
                ) : null}
              </>
            )}
          </div>
        )}
      </div>
    </aside>
  );
}
