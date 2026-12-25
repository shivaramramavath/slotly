'use client';

import { create } from 'zustand';
import { io, type Socket } from 'socket.io-client';
import {
  applyBlueprintOps,
  createEmptyBlueprintState,
  type BlueprintDocumentState,
  type BlueprintOp,
} from '@slotly/ops';
import type { BlueprintValidationReport } from '@slotly/validation';
import { apiFetch } from '@/shared/api/api-client';
import { clientEnv } from '@/config/env';

export type SyncStatus = 'Saved' | 'Saving...' | 'Offline, will sync' | 'Conflict, resolving';

export interface AiProposalState {
  proposalId: string;
  summary: string;
  checks: string[];
  ops: BlueprintOp[];
}

interface BlueprintStore {
  blueprintId: string | null;
  state: BlueprintDocumentState;
  rev: number;
  pendingOps: BlueprintOp[];
  syncStatus: SyncStatus;
  validation: BlueprintValidationReport | null;
  presence: Record<string, { userId: string; email: string; nodeId: string | null }>;
  proposal: AiProposalState | null;
  previewEnabled: boolean;
  socket: Socket | null;

  init: (blueprintId: string, initialState: BlueprintDocumentState, rev: number) => void;
  connectSocket: (blueprintId: string) => void;
  disconnectSocket: () => void;
  enqueueOp: (op: Omit<BlueprintOp, 'opId' | 'schemaVersion' | 'actorId'> & Record<string, unknown>) => void;
  flushPending: () => Promise<void>;
  setProposal: (p: AiProposalState | null) => void;
  setPreviewEnabled: (enabled: boolean) => void;
  sendAiPrompt: (prompt: string, contextNodeId?: string) => void;
  acceptAiProposal: () => void;
  rejectAiProposal: () => void;
  selectNode: (nodeId: string | null) => void;
}

let flushTimer: ReturnType<typeof setTimeout> | null = null;

function storageKey(bpId: string) {
  return `slotly:offline_ops:${bpId}`;
}

export const useBlueprintStore = create<BlueprintStore>((set, get) => ({
  blueprintId: null,
  state: createEmptyBlueprintState(),
  rev: 0,
  pendingOps: [],
  syncStatus: 'Saved',
  validation: null,
  presence: {},
  proposal: null,
  previewEnabled: true,
  socket: null,

  init(blueprintId, initialState, rev) {
    let savedPending: BlueprintOp[] = [];
    if (typeof window !== 'undefined') {
      try {
        const raw = localStorage.getItem(storageKey(blueprintId));
        if (raw) savedPending = JSON.parse(raw) as BlueprintOp[];
      } catch {
        savedPending = [];
      }
    }
    const reapplied =
      savedPending.length > 0 ? applyBlueprintOps(initialState, savedPending).state : initialState;
    set({
      blueprintId,
      state: reapplied,
      rev,
      pendingOps: savedPending,
      syncStatus: savedPending.length > 0 ? 'Offline, will sync' : 'Saved',
    });
  },

  connectSocket(blueprintId) {
    const existing = get().socket;
    if (existing?.connected) return;

    const wsBase = clientEnv.wsUrl;
    const socket = io(`${wsBase}/blueprint`, {
      withCredentials: true,
      transports: ['websocket'],
    });

    socket.on('connect', () => {
      socket.emit('bp:join', { blueprintId, lastRev: get().rev }, (ack: { ok: boolean; rev?: number; state?: BlueprintDocumentState; ops?: BlueprintOp[]; validation?: BlueprintValidationReport }) => {
        if (!ack?.ok) return;
        if (ack.state && ack.rev !== undefined && (get().rev === 0 || ack.rev > get().rev)) {
          const pending = get().pendingOps;
          const nextState =
            pending.length > 0 ? applyBlueprintOps(ack.state, pending).state : ack.state;
          set({
            state: nextState,
            rev: ack.rev,
            validation: ack.validation ?? get().validation,
          });
        }
        if (get().pendingOps.length > 0) {
          void get().flushPending();
        }
      });
    });

    socket.on('disconnect', () => {
      set({ syncStatus: 'Offline, will sync' });
    });

    socket.on('bp:ops', (evt: { rev: number; ops: BlueprintOp[]; state?: BlueprintDocumentState }) => {
      if (evt.rev <= get().rev) return;
      const pending = get().pendingOps;
      const base = evt.state ?? applyBlueprintOps(get().state, evt.ops).state;
      const rebased = pending.length > 0 ? applyBlueprintOps(base, pending).state : base;
      set({ rev: evt.rev, state: rebased });
    });

    socket.on('bp:validation', (evt: { summary: BlueprintValidationReport }) => {
      set({ validation: evt.summary });
    });

    socket.on('bp:presence', (evt: { userId: string; email: string; nodeId: string | null }) => {
      set((s) => ({
        presence: { ...s.presence, [evt.userId]: evt },
      }));
    });

    socket.on('chat:proposal', (proposal: AiProposalState) => {
      set({ proposal, previewEnabled: true });
    });

    socket.on('bp:preview:clear', () => {
      set({ proposal: null });
    });

    set({ socket });
  },

  disconnectSocket() {
    get().socket?.disconnect();
    set({ socket: null });
  },

  enqueueOp(rawOp) {
    const bpId = get().blueprintId;
    if (!bpId) return;

    const op = {
      ...rawOp,
      opId: `op_${crypto.randomUUID()}`,
      schemaVersion: 1,
      actorId: 'local',
    } as BlueprintOp;

    const nextState = applyBlueprintOps(get().state, [op]).state;
    const nextPending = [...get().pendingOps, op];
    if (typeof window !== 'undefined') {
      localStorage.setItem(storageKey(bpId), JSON.stringify(nextPending));
    }
    set({
      state: nextState,
      pendingOps: nextPending,
      syncStatus: 'Saving...',
    });

    if (flushTimer) clearTimeout(flushTimer);
    flushTimer = setTimeout(() => {
      void get().flushPending();
    }, 800);
  },

  async flushPending() {
    const { blueprintId, pendingOps, rev, socket } = get();
    if (!blueprintId || pendingOps.length === 0) return;

    if (socket?.connected) {
      socket.emit(
        'bp:ops',
        { blueprintId, baseRev: rev, ops: pendingOps },
        (ack: { ok: boolean; rev?: number; state?: BlueprintDocumentState; error?: string }) => {
          if (ack?.ok && ack.rev !== undefined && ack.state) {
            if (typeof window !== 'undefined') {
              localStorage.removeItem(storageKey(blueprintId));
            }
            set({
              rev: ack.rev,
              state: ack.state,
              pendingOps: [],
              syncStatus: 'Saved',
            });
          } else if (ack?.error === 'STALE_REV') {
            set({ syncStatus: 'Conflict, resolving' });
            void apiFetch<{ rev: number; state: BlueprintDocumentState }>(
              `/blueprints/${blueprintId}`,
            ).then((latest) => {
              const rebased = applyBlueprintOps(latest.state, pendingOps).state;
              set({ rev: latest.rev, state: rebased });
              void get().flushPending();
            });
          } else {
            set({ syncStatus: 'Offline, will sync' });
          }
        },
      );
      return;
    }

    // HTTP fallback when socket is down
    try {
      const res = await apiFetch<{ rev: number; state: BlueprintDocumentState }>(
        `/blueprints/${blueprintId}/ops`,
        {
          method: 'POST',
          body: { baseRev: rev, ops: pendingOps },
        },
      );
      if (typeof window !== 'undefined') {
        localStorage.removeItem(storageKey(blueprintId));
      }
      set({
        rev: res.rev,
        state: res.state,
        pendingOps: [],
        syncStatus: 'Saved',
      });
    } catch {
      set({ syncStatus: 'Offline, will sync' });
    }
  },

  setProposal: (proposal) => set({ proposal }),
  setPreviewEnabled: (previewEnabled) => set({ previewEnabled }),

  sendAiPrompt(prompt, contextNodeId) {
    const { socket, blueprintId } = get();
    if (!socket || !blueprintId) return;
    socket.emit('ai:prompt', { blueprintId, prompt, contextNodeId });
  },

  acceptAiProposal() {
    const { socket, blueprintId, proposal, rev } = get();
    if (!socket || !blueprintId || !proposal) return;
    socket.emit('ai:accept', {
      blueprintId,
      proposalId: proposal.proposalId,
      baseRev: rev,
      ops: proposal.ops,
    });
    set({ proposal: null });
  },

  rejectAiProposal() {
    const { socket, blueprintId, proposal } = get();
    if (!socket || !blueprintId || !proposal) return;
    socket.emit('ai:reject', { blueprintId, proposalId: proposal.proposalId });
    set({ proposal: null });
  },

  selectNode(nodeId) {
    const { socket, blueprintId } = get();
    if (!socket || !blueprintId) return;
    socket.emit('bp:select', { blueprintId, nodeId });
  },
}));
