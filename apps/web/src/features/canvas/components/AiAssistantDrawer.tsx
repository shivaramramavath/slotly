'use client';

import * as React from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  AtSign,
  Check,
  CheckCircle2,
  Copy,
  FileSpreadsheet,
  History,
  Maximize2,
  Minimize2,
  Paperclip,
  Plus,
  RefreshCw,
  Send,
  Slash,
  Sparkles,
  Square,
  ThumbsDown,
  ThumbsUp,
  Trash2,
  X,
} from 'lucide-react';
import { routes } from '@/config/routes';
import type { AiProposalState } from '@/stores/blueprint-store';
import type {
  AiAttachmentParseDto,
  AiStreamStep,
  AiThreadDto,
} from '@/features/ai-assistant/api/ai-stream.api';

export interface AiChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  facts?: string[];
  feedback?: 'up' | 'down';
}

function renderSafeMarkdown(text: string): React.ReactNode {
  const lines = text.split('\n');
  return lines.map((line, lineIdx) => {
    const isBullet = /^\s*[-*]\s+/.test(line);
    const cleanLine = isBullet ? line.replace(/^\s*[-*]\s+/, '') : line;
    const parts = cleanLine.split(/(\*\*[^*]+\*\*|`[^`]+`)/g).map((part, idx) => {
      if (part.startsWith('**') && part.endsWith('**')) {
        return (
          <strong key={idx} className="font-semibold text-zinc-100">
            {part.slice(2, -2)}
          </strong>
        );
      }
      if (part.startsWith('`') && part.endsWith('`')) {
        return (
          <code
            key={idx}
            className="rounded bg-zinc-800 px-1 py-0.5 font-mono text-[11px] text-zinc-200"
          >
            {part.slice(1, -1)}
          </code>
        );
      }
      return <React.Fragment key={idx}>{part}</React.Fragment>;
    });

    if (isBullet) {
      return (
        <div key={lineIdx} className="flex gap-1.5 pl-1">
          <span className="text-amber-400">•</span>
          <span>{parts}</span>
        </div>
      );
    }
    return (
      <p key={lineIdx} className={lineIdx > 0 ? 'mt-1.5' : undefined}>
        {parts}
      </p>
    );
  });
}

const SLASH_COMMANDS = [
  { cmd: '/add-sections', prompt: 'Add 2 sections (Sec A, Sec B) with strength 60' },
  { cmd: '/assign-faculty', prompt: 'Assign qualified faculty to all unassigned subjects' },
  { cmd: '/assign-rooms', prompt: 'Assign compatible rooms to all subjects' },
  { cmd: '/explain', prompt: 'Explain the current blocking validation issues' },
  { cmd: '/summarize', prompt: 'Summarize the current blueprint status and missing items' },
];

export function AiAssistantDrawer({
  open,
  projectId,
  aiAvailable,
  aiInput,
  aiBusy,
  aiError,
  aiErrorCode,
  proposal,
  messages,
  steps,
  suggestions,
  selectedNodeLabel,
  mentionItems = [],
  threads = [],
  budgetPercent = null,
  attachment,
  onClose,
  onNewChat,
  onSelectThread,
  onDeleteThread,
  onClearContextNode,
  onAiInputChange,
  onAiPrompt,
  onStopStreaming,
  onRetry,
  onAiAccept,
  onAiReject,
  onFeedback,
  onFileUpload,
  onClearAttachment,
}: {
  open: boolean;
  projectId?: string;
  aiAvailable: boolean;
  aiInput: string;
  aiBusy: boolean;
  aiError: string | null;
  aiErrorCode?: string | null;
  proposal: AiProposalState | null;
  messages?: AiChatMessage[];
  steps?: AiStreamStep[];
  suggestions?: string[];
  selectedNodeLabel?: string | null;
  mentionItems?: Array<{ id: string; label: string; kind: string }>;
  threads?: AiThreadDto[];
  budgetPercent?: number | null;
  attachment?: AiAttachmentParseDto | null;
  onClose: () => void;
  onNewChat?: () => void;
  onSelectThread?: (threadId: string) => void;
  onDeleteThread?: (threadId: string) => void;
  onClearContextNode?: () => void;
  onAiInputChange: (v: string) => void;
  onAiPrompt: (overridePrompt?: string) => void;
  onStopStreaming?: () => void;
  onRetry?: () => void;
  onAiAccept: (selectedIndices?: number[]) => void;
  onAiReject: () => void;
  onFeedback?: (messageId: string, rating: 'up' | 'down') => void;
  onFileUpload?: (file: File) => void;
  onClearAttachment?: () => void;
}) {
  const [expanded, setExpanded] = React.useState(false);
  const [historyOpen, setHistoryOpen] = React.useState(false);
  const [threadSearch, setThreadSearch] = React.useState('');
  const [showMentions, setShowMentions] = React.useState(false);
  const [showCommands, setShowCommands] = React.useState(false);
  const [dragActive, setDragActive] = React.useState(false);
  const [selectedOps, setSelectedOps] = React.useState<Set<number>>(
    () => new Set((proposal?.ops ?? []).map((_, idx) => idx)),
  );

  const textareaRef = React.useRef<HTMLTextAreaElement>(null);
  const fileInputRef = React.useRef<HTMLInputElement>(null);
  const scrollRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    if (proposal?.ops) {
      setSelectedOps(new Set(proposal.ops.map((_, idx) => idx)));
    }
  }, [proposal]);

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
  }, [messages, proposal, aiError, aiBusy, steps]);

  if (!open) return null;

  const activeMessages = messages ?? [];
  const activeSteps = steps ?? [];
  const activeSuggestions =
    suggestions && suggestions.length > 0
      ? suggestions
      : [
          'Add 2 sections (Sec A, Sec B)',
          'Assign qualified faculty to subjects',
          'Validate all room assignments',
        ];

  const hasHistory =
    activeMessages.length > 0 || Boolean(proposal) || Boolean(aiError) || aiBusy || Boolean(attachment);

  const statusLabel = !aiAvailable
    ? 'Offline'
    : aiErrorCode === 'AI_RATE_LIMITED'
      ? 'Rate limited'
      : aiBusy
        ? 'Thinking...'
        : 'Ready';

  const submitPrompt = (override?: string) => {
    const text = (override ?? aiInput).trim();
    if (!text || aiBusy) return;
    onAiPrompt(text);
    onAiInputChange('');
    setShowCommands(false);
    setShowMentions(false);
  };

  const filteredThreads = threads.filter((t) =>
    t.title.toLowerCase().includes(threadSearch.trim().toLowerCase()),
  );

  return (
    <aside
      role="dialog"
      aria-label="Slotly AI assistant"
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes('Files')) {
          e.preventDefault();
          setDragActive(true);
        }
      }}
      onDragLeave={() => setDragActive(false)}
      onDrop={(e) => {
        setDragActive(false);
        const file = e.dataTransfer.files?.[0];
        if (file && onFileUpload) {
          e.preventDefault();
          onFileUpload(file);
        }
      }}
      className={`fixed bottom-0 right-0 top-14 z-40 flex flex-col border-l border-zinc-800 bg-[#0b0b0e] shadow-2xl transition-[width] duration-150 ${
        expanded ? 'w-full sm:w-[560px]' : 'w-full sm:w-96'
      }`}
    >
      {dragActive ? (
        <div className="pointer-events-none absolute inset-0 z-50 flex items-center justify-center bg-zinc-950/85 backdrop-blur-sm">
          <div className="rounded-xl border border-dashed border-amber-400/60 bg-amber-500/10 px-6 py-4 text-xs font-medium text-amber-200">
            Drop CSV, TSV, TXT, or JSON file to extract schedule data
          </div>
        </div>
      ) : null}

      {/* Header */}
      <div className="flex shrink-0 items-center justify-between border-b border-zinc-800 px-3.5 py-2.5">
        <div className="flex min-w-0 items-center gap-2">
          <Sparkles className="h-4 w-4 shrink-0 text-yellow-400" />
          <span className="truncate text-sm font-semibold text-zinc-100">Slotly AI</span>
          <span className="rounded-full border border-zinc-800 bg-zinc-900 px-2 py-0.5 font-mono text-[10px] text-zinc-400">
            {statusLabel}
          </span>
          {typeof budgetPercent === 'number' ? (
            <span
              title="Daily institution AI token usage"
              className="hidden rounded-full bg-zinc-900 px-1.5 py-0.5 font-mono text-[10px] text-zinc-500 sm:inline"
            >
              {budgetPercent}%
            </span>
          ) : null}
        </div>
        <div className="flex items-center gap-1">
          {onNewChat ? (
            <button
              type="button"
              onClick={() => {
                setHistoryOpen(false);
                onNewChat();
              }}
              title="New chat"
              aria-label="New chat"
              className="rounded p-1 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
            >
              <Plus className="h-4 w-4" />
            </button>
          ) : null}
          {threads.length > 0 ? (
            <button
              type="button"
              onClick={() => setHistoryOpen((v) => !v)}
              title="Chat history"
              aria-label="Chat history"
              className={`rounded p-1 hover:bg-zinc-800 ${
                historyOpen ? 'bg-zinc-800 text-zinc-100' : 'text-zinc-400 hover:text-zinc-100'
              }`}
            >
              <History className="h-4 w-4" />
            </button>
          ) : null}
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            title={expanded ? 'Compact width' : 'Wide mode'}
            aria-label={expanded ? 'Compact width' : 'Wide mode'}
            className="hidden rounded p-1 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100 sm:inline-flex"
          >
            {expanded ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
          </button>
          <button
            type="button"
            onClick={onClose}
            title="Close Slotly AI"
            aria-label="Close Slotly AI"
            className="rounded p-1 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* History Switcher */}
      {historyOpen ? (
        <div className="flex-1 space-y-2 overflow-y-auto p-3.5 text-xs">
          <input
            value={threadSearch}
            onChange={(e) => setThreadSearch(e.target.value)}
            placeholder="Search conversations..."
            className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 text-xs text-zinc-100 placeholder:text-zinc-500 focus:border-amber-500/50 focus:outline-none"
          />
          {filteredThreads.length === 0 ? (
            <p className="py-6 text-center text-zinc-500">No matching threads.</p>
          ) : (
            filteredThreads.map((t) => (
              <div
                key={t._id}
                className="flex items-center justify-between gap-2 rounded-lg border border-zinc-800 bg-zinc-900/60 px-2.5 py-2 hover:border-zinc-700"
              >
                <button
                  type="button"
                  onClick={() => {
                    onSelectThread?.(t._id);
                    setHistoryOpen(false);
                  }}
                  className="min-w-0 flex-1 text-left"
                >
                  <div className="truncate font-medium text-zinc-200">{t.title}</div>
                  <div className="font-mono text-[10px] text-zinc-500">
                    {new Date(t.updatedAt).toLocaleString()}
                  </div>
                </button>
                {onDeleteThread ? (
                  <button
                    type="button"
                    aria-label={`Delete ${t.title}`}
                    onClick={() => onDeleteThread(t._id)}
                    className="rounded p-1 text-zinc-500 hover:bg-zinc-800 hover:text-red-400"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                ) : null}
              </div>
            ))
          )}
        </div>
      ) : (
        /* Scrollable Chat Stream */
        <div
          ref={scrollRef}
          aria-live="polite"
          className="flex flex-1 flex-col overflow-y-auto px-4 py-4"
        >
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
                Ask questions, attach CSV/JSON files, or describe blueprint changes — add sections,
                assign qualified faculty, or allocate rooms.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {activeMessages.map((msg) => (
                <div
                  key={msg.id}
                  className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}
                >
                  <div
                    className={`max-w-[88%] rounded-2xl px-3 py-2 text-xs leading-relaxed ${
                      msg.role === 'user'
                        ? 'bg-zinc-800 text-zinc-100'
                        : 'border border-zinc-800 bg-zinc-900/70 text-zinc-300'
                    }`}
                  >
                    {msg.role === 'assistant' ? renderSafeMarkdown(msg.text || '...') : msg.text}
                  </div>
                  {msg.role === 'assistant' && msg.text ? (
                    <div className="mt-1 flex items-center gap-1.5 px-1 text-zinc-500">
                      <button
                        type="button"
                        title="Copy response"
                        onClick={() => void navigator.clipboard?.writeText(msg.text)}
                        className="rounded p-0.5 hover:text-zinc-200"
                      >
                        <Copy className="h-3 w-3" />
                      </button>
                      {onFeedback ? (
                        <>
                          <button
                            type="button"
                            title="Helpful"
                            onClick={() => onFeedback(msg.id, 'up')}
                            className={`rounded p-0.5 ${
                              msg.feedback === 'up' ? 'text-emerald-400' : 'hover:text-zinc-200'
                            }`}
                          >
                            <ThumbsUp className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            title="Not helpful"
                            onClick={() => onFeedback(msg.id, 'down')}
                            className={`rounded p-0.5 ${
                              msg.feedback === 'down' ? 'text-red-400' : 'hover:text-zinc-200'
                            }`}
                          >
                            <ThumbsDown className="h-3 w-3" />
                          </button>
                        </>
                      ) : null}
                    </div>
                  ) : null}
                </div>
              ))}

              {activeSteps.length > 0 ? (
                <div className="space-y-1 rounded-xl border border-zinc-800 bg-zinc-900/50 p-2.5 text-[11px]">
                  {activeSteps.map((s, idx) => (
                    <div key={idx} className="flex items-center gap-2 text-zinc-300">
                      {s.status === 'done' ? (
                        <Check className="h-3 w-3 text-emerald-400" />
                      ) : (
                        <span className="h-2 w-2 animate-pulse rounded-full bg-amber-400" />
                      )}
                      <span>{s.step}</span>
                    </div>
                  ))}
                </div>
              ) : null}

              {attachment ? (
                <div className="space-y-2 rounded-xl border border-zinc-800 bg-zinc-900/70 p-3 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <FileSpreadsheet className="h-4 w-4 text-amber-400" />
                      <span className="font-medium text-zinc-100">{attachment.filename}</span>
                      <span className="rounded bg-zinc-800 px-1.5 py-0.5 font-mono text-[10px] text-zinc-300">
                        {attachment.totalRows} rows · {attachment.detectedKind}
                      </span>
                    </div>
                    {onClearAttachment ? (
                      <button
                        type="button"
                        onClick={onClearAttachment}
                        title="Remove file"
                        className="rounded p-1 text-zinc-500 hover:text-zinc-200"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    ) : null}
                  </div>
                  {attachment.warnings.map((w, i) => (
                    <p key={i} className="text-[11px] text-amber-300">
                      {w}
                    </p>
                  ))}
                  {attachment.rows.length > 0 ? (
                    <div className="max-h-32 overflow-auto rounded border border-zinc-800">
                      <table className="w-full text-left font-mono text-[10px]">
                        <thead className="bg-zinc-950 text-zinc-400">
                          <tr>
                            {attachment.headers.slice(0, 4).map((h) => (
                              <th key={h} className="px-2 py-1">
                                {h}
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-zinc-800/70 text-zinc-300">
                          {attachment.rows.slice(0, 5).map((r, rIdx) => (
                            <tr key={rIdx}>
                              {attachment.headers.slice(0, 4).map((h) => (
                                <td key={h} className="truncate px-2 py-1">
                                  {r[h]}
                                </td>
                              ))}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  ) : null}
                  {projectId ? (
                    <Link
                      href={routes.resourceImport()}
                      className="inline-block text-[11px] text-amber-400 hover:underline"
                    >
                      Open in full Import engine →
                    </Link>
                  ) : null}
                </div>
              ) : null}

              {aiError ? (
                <div
                  role="alert"
                  className="flex items-start justify-between gap-2 rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-300"
                >
                  <div className="flex items-start gap-2">
                    <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    <span>{aiError}</span>
                  </div>
                  {onRetry ? (
                    <button
                      type="button"
                      onClick={onRetry}
                      className="inline-flex shrink-0 items-center gap-1 rounded border border-red-400/40 px-2 py-1 text-[11px] text-red-200 hover:bg-red-500/20"
                    >
                      <RefreshCw className="h-3 w-3" />
                      Retry
                    </button>
                  ) : null}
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

                  {proposal.ops.length > 0 ? (
                    <div className="space-y-1">
                      {proposal.ops.map((op, idx) => (
                        <label
                          key={op.opId ?? idx}
                          className="flex cursor-pointer items-center gap-2 rounded border border-zinc-800/80 bg-zinc-950/60 px-2 py-1 text-[11px] text-zinc-300"
                        >
                          <input
                            type="checkbox"
                            checked={selectedOps.has(idx)}
                            onChange={(e) => {
                              setSelectedOps((prev) => {
                                const next = new Set(prev);
                                if (e.target.checked) next.add(idx);
                                else next.delete(idx);
                                return next;
                              });
                            }}
                            className="accent-amber-500"
                          />
                          <span className="truncate font-mono text-[10px] text-zinc-300">
                            {op.type}
                          </span>
                        </label>
                      ))}
                    </div>
                  ) : null}

                  {proposal.checks.length > 0 ? (
                    <ul className="list-disc space-y-1 pl-4 text-[11px] text-zinc-400">
                      {proposal.checks.map((c, i) => (
                        <li key={i}>{c}</li>
                      ))}
                    </ul>
                  ) : null}

                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <button
                      type="button"
                      disabled={aiBusy || selectedOps.size === 0}
                      onClick={() => onAiAccept(Array.from(selectedOps))}
                      className="rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-medium text-zinc-950 transition hover:bg-amber-400 disabled:opacity-50"
                    >
                      {selectedOps.size === proposal.ops.length
                        ? 'Apply Changes'
                        : `Apply (${selectedOps.size})`}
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
      )}

      {/* Bottom-Docked Context, Suggestions & Composer */}
      {aiAvailable && !historyOpen ? (
        <div className="mt-auto shrink-0 space-y-2 border-t border-zinc-800/80 bg-[#0b0b0e] p-3">
          {selectedNodeLabel ? (
            <div className="flex items-center gap-1.5">
              <span className="inline-flex items-center gap-1 rounded-full border border-zinc-700 bg-zinc-900 px-2 py-0.5 text-[10px] text-zinc-300">
                <AtSign className="h-2.5 w-2.5 text-amber-400" />
                {selectedNodeLabel}
                {onClearContextNode ? (
                  <button
                    type="button"
                    aria-label="Clear selected node context"
                    onClick={onClearContextNode}
                    className="ml-0.5 text-zinc-500 hover:text-zinc-200"
                  >
                    <X className="h-2.5 w-2.5" />
                  </button>
                ) : null}
              </span>
            </div>
          ) : null}

          <div className="flex flex-wrap gap-1.5">
            {activeSuggestions.map((suggestion) => (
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

          {showCommands ? (
            <div className="max-h-36 overflow-y-auto rounded-lg border border-zinc-800 bg-zinc-950 p-1 text-xs">
              {SLASH_COMMANDS.map((c) => (
                <button
                  key={c.cmd}
                  type="button"
                  onClick={() => {
                    onAiInputChange(c.prompt);
                    setShowCommands(false);
                    textareaRef.current?.focus();
                  }}
                  className="flex w-full items-center justify-between rounded px-2 py-1 text-left text-zinc-200 hover:bg-zinc-800"
                >
                  <span className="font-mono text-[11px] text-amber-400">{c.cmd}</span>
                  <span className="truncate pl-2 text-[11px] text-zinc-400">{c.prompt}</span>
                </button>
              ))}
            </div>
          ) : null}

          {showMentions && mentionItems.length > 0 ? (
            <div className="max-h-36 overflow-y-auto rounded-lg border border-zinc-800 bg-zinc-950 p-1 text-xs">
              {mentionItems.slice(0, 10).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => {
                    onAiInputChange(`${aiInput}@${m.label} `.replace(/@\s*$/, `@${m.label} `));
                    setShowMentions(false);
                    textareaRef.current?.focus();
                  }}
                  className="flex w-full items-center justify-between rounded px-2 py-1 text-left text-zinc-200 hover:bg-zinc-800"
                >
                  <span className="truncate">{m.label}</span>
                  <span className="font-mono text-[10px] uppercase text-zinc-500">{m.kind}</span>
                </button>
              ))}
            </div>
          ) : null}

          <div className="rounded-xl border border-zinc-800 bg-zinc-900 p-2.5 transition focus-within:border-amber-500/60 focus-within:ring-1 focus-within:ring-amber-500/30">
            <textarea
              ref={textareaRef}
              rows={2}
              value={aiInput}
              placeholder="Ask Slotly AI, type / for commands or @ to mention..."
              onChange={(e) => {
                const v = e.target.value;
                onAiInputChange(v);
                setShowCommands(v.startsWith('/'));
                setShowMentions(/@\w*$/.test(v));
              }}
              onKeyDown={(e) => {
                if (e.key === 'Escape' && aiBusy && onStopStreaming) {
                  e.preventDefault();
                  onStopStreaming();
                  return;
                }
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  submitPrompt();
                }
              }}
              className="max-h-28 w-full resize-none overflow-y-auto bg-transparent text-xs leading-relaxed text-zinc-100 placeholder:text-zinc-500 focus:outline-none"
            />
            <div className="mt-2 flex items-center justify-between pt-1">
              <div className="flex items-center gap-1.5">
                {onFileUpload ? (
                  <>
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept=".csv,.tsv,.txt,.json"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) onFileUpload(file);
                        e.target.value = '';
                      }}
                    />
                    <button
                      type="button"
                      title="Attach CSV, TSV, TXT, or JSON"
                      onClick={() => fileInputRef.current?.click()}
                      className="rounded p-1 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
                    >
                      <Paperclip className="h-3.5 w-3.5" />
                    </button>
                  </>
                ) : null}
                <button
                  type="button"
                  title="Commands (/)"
                  onClick={() => setShowCommands((v) => !v)}
                  className="rounded p-1 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
                >
                  <Slash className="h-3 w-3" />
                </button>
                <span className="font-mono text-[10px] text-zinc-500">Enter to send</span>
              </div>

              {aiBusy && onStopStreaming ? (
                <button
                  type="button"
                  onClick={onStopStreaming}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-800 px-3 py-1.5 text-xs font-medium text-zinc-100 transition hover:bg-zinc-700"
                >
                  <Square className="h-3 w-3 fill-current" />
                  <span>Stop</span>
                </button>
              ) : (
                <button
                  type="button"
                  disabled={!aiInput.trim()}
                  onClick={() => submitPrompt()}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-medium text-zinc-950 transition hover:bg-amber-400 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <Send className="h-3 w-3" />
                  <span>Send</span>
                </button>
              )}
            </div>
          </div>
        </div>
      ) : null}
    </aside>
  );
}
