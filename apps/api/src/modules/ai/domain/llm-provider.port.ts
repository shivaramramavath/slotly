import type { BlueprintDocumentState, BlueprintOp } from '@slotly/ops';
import type { ValidationSnapshot } from '@slotly/validation';

export const AI_TOKENS = {
  LLM_PROVIDER: Symbol('LLM_PROVIDER'),
  BUDGET_STORE: Symbol('AI_BUDGET_STORE'),
  THREAD_STORE: Symbol('AI_THREAD_STORE'),
  PLANNER_GRAPH: Symbol('AI_PLANNER_GRAPH'),
} as const;

export interface AiProposalRecord {
  _id: string;
  institutionId: string;
  blueprintId: string;
  projectId: string;
  userId: string;
  threadId: string;
  promptSummary: string;
  summary: string;
  checks: string[];
  ops: BlueprintOp[];
  baseRev: number;
  status: 'PENDING' | 'ACCEPTED' | 'REJECTED';
  createdAt: Date;
  expiresAt: Date;
}

export interface AiThreadRecord {
  _id: string;
  institutionId: string;
  userId: string;
  projectId: string;
  blueprintId: string;
  title: string;
  lastProposalId?: string;
  rev?: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface AiMessageRecord {
  _id: string;
  threadId: string;
  institutionId: string;
  role: 'user' | 'assistant';
  content: string;
  proposalId?: string;
  facts?: string[];
  createdAt: Date;
}

export interface AiFeedbackRecord {
  _id: string;
  institutionId: string;
  threadId: string;
  messageId: string;
  userId: string;
  rating: 'up' | 'down';
  comment?: string;
  createdAt: Date;
}

export interface IAiProposalStore {
  consumeDailyBudget(institutionId: string, tokens: number, limit: number): Promise<boolean>;
  getDailyBudgetUsage?(institutionId: string, limit: number): Promise<{ used: number; limit: number; percent: number }>;
  saveProposal(record: AiProposalRecord): Promise<void>;
  findProposal(institutionId: string, proposalId: string): Promise<AiProposalRecord | null>;
  markProposalStatus(
    institutionId: string,
    proposalId: string,
    status: 'ACCEPTED' | 'REJECTED',
  ): Promise<void>;
  saveThreadMetadata(params: {
    institutionId: string;
    userId: string;
    blueprintId: string;
    lastProposalId: string;
    rev: number;
  }): Promise<void>;
  listThreads?(institutionId: string, userId: string, projectId: string): Promise<AiThreadRecord[]>;
  upsertThread?(thread: Omit<AiThreadRecord, 'createdAt' | 'updatedAt'>): Promise<AiThreadRecord>;
  renameThread?(institutionId: string, threadId: string, title: string): Promise<void>;
  deleteThread?(institutionId: string, threadId: string): Promise<void>;
  saveMessage?(msg: AiMessageRecord): Promise<void>;
  listMessages?(institutionId: string, threadId: string): Promise<AiMessageRecord[]>;
  saveFeedback?(fb: AiFeedbackRecord): Promise<void>;
}

export interface IBlueprintPlannerGraph {
  run(params: {
    institutionId: string;
    projectId: string;
    blueprintId: string;
    actorId: string;
    prompt: string;
    selectedNodeId?: string;
    bpState: BlueprintDocumentState;
    snapshotResources: ValidationSnapshot;
    maxOps: number;
  }): Promise<{
    proposal: AiProposal;
    baseRev: number;
    dryRunValid: boolean;
    dryRunIssues: string[];
  }>;
}

export interface AiContextSummary {
  blueprintId: string;
  projectId: string;
  sectionNames: Array<{ id: string; name: string; strength: number }>;
  subjectNames: Array<{ id: string; code: string; name: string; periodsPerWeek: number }>;
  facultyNames: Array<{ id: string; name: string }>;
  roomNames: Array<{
    id: string;
    name: string;
    type: string;
    capacity: number;
    equipment?: string[];
    unavailableCount?: number;
  }>;
  sectionAndBatchNodes?: Array<{
    id: string;
    label: string;
    level: 'section' | 'batch';
    strength?: number;
    ownRoomIds: string[];
    inheritedRoomIds: string[];
    parentSectionId: string | null;
  }>;
  inheritanceSummary?: Array<{
    id: string;
    label: string;
    level: string;
    facultyCount: number;
    subjectCount: number;
    roomCount: number;
    hasOverrides: boolean;
  }>;
  selectedNodeId?: string;
}

export interface AiProposal {
  proposalId: string;
  summary: string;
  checks: string[];
  ops: BlueprintOp[];
  estimatedTokens?: number;
}

export interface AiPlanInput {
  actorId: string;
  prompt: string;
  context: AiContextSummary;
  repairIssues?: string[];
}

export interface AiExplainInput {
  kind: 'validation' | 'generation_failure' | 'diff_summary' | 'csv_mapping' | 'auto_assign';
  facts: Record<string, unknown>;
}

export interface AiChatStreamInput {
  prompt: string;
  context: AiContextSummary;
  history?: Array<{ role: 'user' | 'assistant'; content: string }>;
  attachmentSummary?: string;
  signal?: AbortSignal;
}

export interface ILlmProvider {
  readonly isAvailable: boolean;
  plan(input: AiPlanInput): Promise<AiProposal>;
  explain(input: AiExplainInput): AsyncIterable<string>;
  streamChat?(input: AiChatStreamInput): AsyncIterable<string>;
  proposeBlueprintChanges(input: {
    actorId: string;
    prompt: string;
    contextNodeId?: string;
  }): Promise<AiProposal>;
}
