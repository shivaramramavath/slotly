import { clientEnv } from '@/config/env';
import { apiFetch } from '@/shared/api/api-client';
import type { AiProposalState } from '@/features/blueprint';

export interface AiStreamStep {
  step: string;
  status: 'active' | 'done';
}

export interface AiThreadDto {
  _id: string;
  title: string;
  updatedAt: string;
}

export interface AiMessageDto {
  _id: string;
  role: 'user' | 'assistant';
  content: string;
  proposalId?: string;
  facts?: string[];
  createdAt: string;
}

export interface AiAttachmentParseDto {
  filename: string;
  detectedKind: 'subjects' | 'faculty' | 'rooms' | 'unknown';
  headers: string[];
  rows: Record<string, string>[];
  warnings: string[];
  totalRows: number;
}

function readCsrfCookie(): string | null {
  if (typeof document === 'undefined') return null;
  const match = document.cookie.match(/(?:^|;\s*)slotly_csrf=([^;]+)/);
  return match ? decodeURIComponent(match[1]!) : null;
}

export interface StreamChatParams {
  projectId: string;
  prompt: string;
  threadId?: string;
  selectedNodeId?: string;
  attachmentSummary?: string;
  signal: AbortSignal;
  idleTimeoutMs?: number;
  onStarted?: (evt: { runId: string; threadId: string; messageId: string }) => void;
  onStep?: (evt: AiStreamStep) => void;
  onToken?: (evt: { seq: number; text: string }) => void;
  onProposal?: (evt: AiProposalState & { dryRunValid?: boolean; dryRunIssues?: string[] }) => void;
  onError?: (evt: { code: string; message: string; retryable: boolean }) => void;
  onDone?: (evt: { messageId?: string; cancelled?: boolean; budget?: { percent: number } }) => void;
}

export async function streamAiChat(params: StreamChatParams): Promise<void> {
  const csrf = readCsrfCookie();
  const res = await fetch(`${clientEnv.apiUrl}/ai/projects/${params.projectId}/stream`, {
    method: 'POST',
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...(csrf ? { 'X-CSRF-Token': csrf } : {}),
    },
    body: JSON.stringify({
      prompt: params.prompt,
      threadId: params.threadId,
      selectedNodeId: params.selectedNodeId,
      attachmentSummary: params.attachmentSummary,
    }),
    signal: params.signal,
  });

  if (!res.ok || !res.body) {
    const errText = await res.text().catch(() => '');
    params.onError?.({
      code: res.status === 429 ? 'AI_RATE_LIMITED' : 'AI_UNAVAILABLE',
      message: errText || `AI stream failed (${res.status})`,
      retryable: res.status >= 500 || res.status === 429,
    });
    return;
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  const idleMs = params.idleTimeoutMs ?? 25_000;
  let idleTimer: ReturnType<typeof setTimeout> | null = null;
  let idleTimedOut = false;

  const resetIdle = () => {
    if (idleTimer) clearTimeout(idleTimer);
    idleTimer = setTimeout(() => {
      idleTimedOut = true;
      void reader.cancel().catch(() => undefined);
      params.onError?.({
        code: 'AI_TIMEOUT',
        message: 'Stream idle timeout — no events received from AI.',
        retryable: true,
      });
    }, idleMs);
  };

  resetIdle();

  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done || idleTimedOut) break;
      resetIdle();
      buffer += decoder.decode(value, { stream: true });

      const frames = buffer.split('\n\n');
      buffer = frames.pop() ?? '';

      for (const frame of frames) {
        const lines = frame.split('\n');
        let eventName = 'message';
        let dataStr = '';
        for (const line of lines) {
          if (line.startsWith('event:')) {
            eventName = line.slice(6).trim();
          } else if (line.startsWith('data:')) {
            dataStr += line.slice(5).trim();
          }
        }
        if (!dataStr) continue;
        try {
          const payload = JSON.parse(dataStr) as Record<string, unknown>;
          if (eventName === 'started') params.onStarted?.(payload as never);
          else if (eventName === 'step') params.onStep?.(payload as never);
          else if (eventName === 'token') params.onToken?.(payload as never);
          else if (eventName === 'proposal') params.onProposal?.(payload as never);
          else if (eventName === 'error') params.onError?.(payload as never);
          else if (eventName === 'done') params.onDone?.(payload as never);
        } catch {
          // ignore malformed SSE JSON frame
        }
      }
    }
  } finally {
    if (idleTimer) clearTimeout(idleTimer);
  }
}

export function cancelAiRun(runId: string) {
  return apiFetch<{ ok: boolean }>(`/ai/runs/${runId}/cancel`, { method: 'POST' });
}

export function fetchAiBudget() {
  return apiFetch<{ used: number; limit: number; percent: number }>('/ai/budget');
}

export function fetchAiThreads(projectId: string) {
  return apiFetch<AiThreadDto[]>(`/ai/projects/${projectId}/threads`);
}

export function fetchThreadMessages(threadId: string) {
  return apiFetch<AiMessageDto[]>(`/ai/threads/${threadId}/messages`);
}

export function renameAiThread(threadId: string, title: string) {
  return apiFetch<{ ok: boolean }>(`/ai/threads/${threadId}`, { method: 'PATCH', body: { title } });
}

export function deleteAiThread(threadId: string) {
  return apiFetch<{ ok: boolean }>(`/ai/threads/${threadId}`, { method: 'DELETE' });
}

export function submitAiFeedback(
  threadId: string,
  messageId: string,
  rating: 'up' | 'down',
  comment?: string,
) {
  return apiFetch<{ ok: boolean }>(`/ai/threads/${threadId}/feedback`, {
    method: 'POST',
    body: { messageId, rating, comment },
  });
}

export function parseAiAttachment(filename: string, content: string) {
  return apiFetch<AiAttachmentParseDto>('/ai/attachments/parse', {
    method: 'POST',
    body: { filename, content },
  });
}
