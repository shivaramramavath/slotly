'use client';

import * as React from 'react';
import { CheckCircle2, Sparkles, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { AiProposalState } from '@/stores/blueprint-store';

export function AiAssistantDrawer({
  open,
  aiAvailable,
  aiInput,
  aiBusy,
  aiError,
  proposal,
  onClose,
  onAiInputChange,
  onAiPrompt,
  onAiAccept,
  onAiReject,
}: {
  open: boolean;
  aiAvailable: boolean;
  aiInput: string;
  aiBusy: boolean;
  aiError: string | null;
  proposal: AiProposalState | null;
  onClose: () => void;
  onAiInputChange: (v: string) => void;
  onAiPrompt: () => void;
  onAiAccept: () => void;
  onAiReject: () => void;
}) {
  if (!open) return null;

  return (
    <aside
      role="dialog"
      aria-label="Slotly AI assistant"
      className="fixed bottom-4 right-4 top-16 z-50 flex w-96 flex-col rounded-2xl border border-white/15 bg-[#0b0b0e] shadow-2xl"
    >
      <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
        <div className="flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-yellow-400" />
          <span className="text-xs font-semibold text-zinc-100">Slotly AI</span>
        </div>
        <button
          type="button"
          onClick={onClose}
          title="Close Slotly AI"
          aria-label="Close Slotly AI"
          className="rounded p-1 text-zinc-400 transition hover:bg-white/10 hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="flex-1 space-y-3 overflow-y-auto p-4 text-xs">
        {!aiAvailable ? (
          <p className="rounded-lg border border-white/10 bg-zinc-950 p-3 text-zinc-400">
            Slotly AI is not configured on this environment.
          </p>
        ) : (
          <>
            <div className="flex flex-wrap gap-1.5">
              {[
                'Add 2 sections (Sec A, Sec B)',
                'Assign qualified faculty to subjects',
                'Assign rooms to subjects',
              ].map((suggestion) => (
                <button
                  key={suggestion}
                  type="button"
                  onClick={() => onAiInputChange(suggestion)}
                  className="rounded-full border border-white/15 bg-zinc-950 px-2.5 py-1 text-[11px] text-zinc-300 transition hover:border-white/35 hover:text-white"
                >
                  {suggestion}
                </button>
              ))}
            </div>

            <textarea
              rows={4}
              value={aiInput}
              placeholder="Ask Slotly AI to add sections, assign faculty or rooms, or adjust periods..."
              onChange={(e) => onAiInputChange(e.target.value)}
              onKeyDown={(e) => {
                if ((e.ctrlKey || e.metaKey) && e.key === 'Enter' && aiInput.trim() && !aiBusy) {
                  e.preventDefault();
                  onAiPrompt();
                }
              }}
              className="w-full rounded-lg border border-white/15 bg-zinc-950 p-2.5 text-xs text-zinc-100 placeholder:text-zinc-500 focus:border-white/40 focus:outline-none"
            />

            <Button
              variant="primary"
              size="sm"
              className="w-full"
              disabled={aiBusy || !aiInput.trim()}
              onClick={onAiPrompt}
            >
              {aiBusy ? 'Thinking...' : 'Propose changes'}
            </Button>

            {aiError ? (
              <p
                role="alert"
                className="rounded-lg border border-red-500/30 bg-red-500/10 p-2 text-red-300"
              >
                {aiError}
              </p>
            ) : null}

            {proposal ? (
              <div className="space-y-2.5 rounded-xl border border-white/15 bg-zinc-950 p-3">
                <div className="flex items-start gap-2">
                  <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" />
                  <div className="space-y-1">
                    <p className="font-medium text-zinc-100">{proposal.summary}</p>
                    <p className="font-mono text-[10px] text-zinc-400">
                      {proposal.ops.length} proposed operation(s)
                    </p>
                  </div>
                </div>
                {proposal.checks.length > 0 ? (
                  <ul className="list-disc space-y-0.5 pl-5 text-[11px] text-zinc-300">
                    {proposal.checks.map((c, i) => (
                      <li key={i}>{c}</li>
                    ))}
                  </ul>
                ) : null}
                <div className="flex gap-2">
                  <Button variant="primary" size="sm" disabled={aiBusy} onClick={onAiAccept}>
                    Accept &amp; apply
                  </Button>
                  <Button variant="secondary" size="sm" disabled={aiBusy} onClick={onAiReject}>
                    Reject
                  </Button>
                </div>
              </div>
            ) : null}
          </>
        )}
      </div>
    </aside>
  );
}
