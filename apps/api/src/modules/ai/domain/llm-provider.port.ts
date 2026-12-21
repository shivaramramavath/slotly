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

export interface IAiProposalStore {
  consumeDailyBudget(institutionId: string, tokens: number, limit: number): Promise<boolean>;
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
  roomNames: Array<{ id: string; name: string; type: string; capacity: number }>;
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

export interface ILlmProvider {
  readonly isAvailable: boolean;
  plan(input: AiPlanInput): Promise<AiProposal>;
  explain(input: AiExplainInput): AsyncIterable<string>;
  proposeBlueprintChanges(input: {
    actorId: string;
    prompt: string;
    contextNodeId?: string;
  }): Promise<AiProposal>;
}
