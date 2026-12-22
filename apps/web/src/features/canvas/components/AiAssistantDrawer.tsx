'use client';

import * as React from 'react';
import { CheckCircle2, Plus, Send, Sparkles, X } from 'lucide-react';
import type { AiProposalState } from '@/stores/blueprint-store';

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
}

const SUGGESTIONS = [
  'Add 2 sections (Sec A, Sec B)',
  'Assign qualified faculty to subjects',
  'Assign rooms to subjects',
] as const;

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
  const [messages, setMessages] = React.useState<ChatMessage[]>([]);
  const textareaRef = React.useRef<HTMLTextAreaElement>(null);
  const scrollRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 112)}px`;
  }, [aiInput]);

  React.useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, proposal, aiError, aiBusy]);

  if (!open) return null;

  const submitPrompt = () => {
    const trimmed = aiInput.trim();
    if (!trimmed || aiBusy) return;
    setMessages((prev) => [
      ...prev,
      { id: `u_${Date.now()}`, role: 'user', text: trimmed },
    ]);
    onAiPrompt();
  };

  const hasHistory = messages.length > 0 || Boolean(proposal) || Boolean(aiError) || aiBusy;

  return (
    <aside
      role="dialog"
      aria-label="Slotly AI assistant"
      className="fixed inset-y-0 right-0 z-50 flex h-screen w-96 flex-col border-l border-zinc-800 bg-[#0b0b0e] shadow-2xl"
    >
      {/* Header */}
      <div className="flex shrink-0 items-center justify-between border-b border-zinc-800 px-4 py-3">
        <div className="flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-yellow-400" />
          <span className="text-sm font-semibold text-zinc-100">Slotly AI</span>
          <span className="rounded-full border border-zinc-800 bg-zinc-900 px-2 py-0.5 font-mono text-[10px] text-zinc-400">
            {!aiAvailable ? 'Offline' : aiBusy ? 'Thinking...' : 'Ready'}
          </span>
        </div>
        <button
          type="button"
          onClick={onClose}
          title="Close Slotly AI"
          aria-label="Close Slotly AI"
          className="rounded-md p-1 text-zinc-400 transition hover:bg-zinc-800 hover:text-zinc-100"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Scrollable Chat Stream */}
      <div ref={scrollRef} className="flex flex-1 flex-col overflow-y-auto px-4 py-4">
        {!aiAvailable ? (
          <div className="my-auto rounded-xl border border-zinc-800 bg-zinc-900/60 p-4 text-center text-xs text-zinc-400">
            Slotly AI is not configured on this environment.
          </div>
        ) : !hasHistory ? (
          <div className="my-auto flex flex-col items-center px-3 text-center">
            <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-2xl bg-amber-500/10 text-amber-400 ring-1 ring-amber-500/20">
              <Sparkles className="h-5 w-5" />
            </div>
            <h3 className="text-sm font-semibold text-zinc-100">Schedule Assistant</h3>
            <p className="mt-1.5 max-w-[260px] text-xs leading-relaxed text-zinc-400">
              Describe blueprint changes in plain language — add sections, assign qualified faculty,
              or allocate compatible rooms.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
              >
                <div
                  className={`max-w-[85%] rounded-2xl px-3 py-2 text-xs leading-relaxed ${
                    msg.role === 'user'
                      ? 'bg-zinc-800 text-zinc-100'
                      : 'border border-zinc-800 bg-zinc-900/70 text-zinc-300'
                  }`}
                >
                  {msg.text}
                </div>
              </div>
            ))}

            {aiBusy && !proposal ? (
              <div className="flex justify-start">
                <div className="rounded-2xl border border-zinc-800 bg-zinc-900/70 px-3 py-2 text-xs text-zinc-400">
                  Drafting schedule changes...
                </div>
              </div>
            ) : null}

            {aiError ? (
              <div
                role="alert"
                className="rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-300"
              >
                {aiError}
              </div>
            ) : null}

            {proposal ? (
              <div className="space-y-3 rounded-xl border border-zinc-800 bg-zinc-900/80 p-3.5 text-xs">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-amber-400" />
                    <span className="font-semibold text-zinc-100">Proposed Changes</span>
                  </div>
                  <span className="rounded-full bg-amber-500/10 px-2 py-0.5 font-mono text-[10px] text-amber-300">
                    {proposal.ops.length} {proposal.ops.length === 1 ? 'op' : 'ops'}
                  </span>
                </div>

                <p className="leading-relaxed text-zinc-300">{proposal.summary}</p>

                {proposal.checks.length > 0 ? (
                  <ul className="list-disc space-y-1 pl-4 text-[11px] text-zinc-400">
                    {proposal.checks.map((c, i) => (
                      <li key={i}>{c}</li>
                    ))}
                  </ul>
                ) : null}

                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="button"
                    disabled={aiBusy}
                    onClick={onAiAccept}
                    className="rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-medium text-zinc-950 transition hover:bg-amber-400 disabled:opacity-50"
                  >
                    Apply Changes
                  </button>
                  <button
                    type="button"
                    disabled={aiBusy}
                    onClick={onAiReject}
                    className="rounded-lg border border-zinc-700 bg-transparent px-3 py-1.5 text-xs font-medium text-zinc-300 transition hover:border-zinc-500 hover:text-zinc-100 disabled:opacity-50"
                  >
                    Discard
                  </button>
                </div>
              </div>
            ) : null}
          </div>
        )}
      </div>

      {/* Bottom-Docked Suggestions & Input */}
      {aiAvailable ? (
        <div className="mt-auto shrink-0 space-y-2.5 border-t border-zinc-800/80 bg-[#0b0b0e] p-3">
          <div className="flex flex-wrap gap-1.5">
            {SUGGESTIONS.map((suggestion) => (
              <button
                key={suggestion}
                type="button"
                onClick={() => {
                  onAiInputChange(suggestion);
                  textareaRef.current?.focus();
                }}
                className="inline-flex items-center gap-1 rounded-full border border-zinc-800 bg-zinc-900/70 px-2.5 py-1 text-[11px] text-zinc-300 transition hover:border-amber-500/50 hover:text-zinc-100"
              >
                <Plus className="h-3 w-3 text-amber-400" />
                <span>{suggestion}</span>
              </button>
            ))}
          </div>

          <div className="rounded-xl border border-zinc-800 bg-zinc-900 p-2.5 transition focus-within:border-amber-500/60 focus-within:ring-1 focus-within:ring-amber-500/30">
            <textarea
              ref={textareaRef}
              rows={2}
              value={aiInput}
              placeholder="Ask Slotly AI to add sections, assign faculty or rooms..."
              onChange={(e) => onAiInputChange(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  submitPrompt();
                }
              }}
              className="max-h-28 w-full resize-none overflow-y-auto bg-transparent text-xs leading-relaxed text-zinc-100 placeholder:text-zinc-500 focus:outline-none"
            />
            <div className="mt-2 flex items-center justify-between pt-1">
              <span className="font-mono text-[10px] text-zinc-500">Enter to send</span>
              <button
                type="button"
                disabled={aiBusy || !aiInput.trim()}
                onClick={submitPrompt}
                className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-medium text-zinc-950 transition hover:bg-amber-400 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Send className="h-3 w-3" />
                <span>{aiBusy ? 'Thinking...' : 'Send'}</span>
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </aside>
  );
}
