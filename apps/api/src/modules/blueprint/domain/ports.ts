import type { BlueprintDocumentState, BlueprintOp } from '@slotly/ops';
import type { BlueprintValidationReport } from '@slotly/validation';

export const BLUEPRINT_TOKENS = {
  BLUEPRINT_REPO: Symbol('BLUEPRINT_REPO'),
  BLUEPRINT_CACHE: Symbol('BLUEPRINT_CACHE'),
} as const;

export interface IBlueprintCache {
  readonly metrics: {
    hits: number;
    misses: number;
    casRejections: number;
    singleFlightSaved: number;
    recomputes: number;
    negativeHits: number;
  };
  getOrRebuildHotState(
    institutionId: string,
    blueprintId: string,
  ): Promise<BlueprintDocumentState | null>;
  updateHotCopy(
    institutionId: string,
    blueprintId: string,
    expectedRev: number,
    nextState: BlueprintDocumentState,
    changedNodeIds?: readonly string[],
  ): Promise<void>;
  getOrComputeGraph<T extends { rev: number }>(
    institutionId: string,
    blueprintId: string,
    expectedRev: number,
    compute: () => Promise<T>,
  ): Promise<T>;
}

export interface BlueprintMetaEntity {
  _id: string;
  institutionId: string;
  projectId: string;
  rev: number;
  undoStacks: Record<string, BlueprintOp[][]>;
  redoStacks: Record<string, BlueprintOp[][]>;
  createdAt: Date;
  updatedAt: Date;
}

export interface BlueprintOpLogEntry {
  _id: string;
  institutionId: string;
  blueprintId: string;
  opId: string;
  rev: number;
  actorId: string;
  op: BlueprintOp;
  createdAt: Date;
}

export interface ValidationRunEntity {
  _id: string;
  institutionId: string;
  blueprintId: string;
  rev: number;
  report: BlueprintValidationReport;
  createdAt: Date;
}

export interface IBlueprintRepository {
  initializeBlueprint(
    institutionId: string,
    projectId: string,
    blueprintId: string,
    initialState: BlueprintDocumentState,
  ): Promise<void>;
  getMeta(institutionId: string, blueprintId: string): Promise<BlueprintMetaEntity | null>;
  getState(institutionId: string, blueprintId: string): Promise<BlueprintDocumentState | null>;
  hasOpId(institutionId: string, blueprintId: string, opId: string): Promise<boolean>;
  appendOpsWriteThrough(
    institutionId: string,
    blueprintId: string,
    entries: BlueprintOpLogEntry[],
    nextRev: number,
    nextState: BlueprintDocumentState,
    undoStacks: Record<string, BlueprintOp[][]>,
    redoStacks: Record<string, BlueprintOp[][]>,
  ): Promise<void>;
  listOpsSince(
    institutionId: string,
    blueprintId: string,
    sinceRev: number,
  ): Promise<BlueprintOpLogEntry[]>;
  saveValidationRun(
    institutionId: string,
    blueprintId: string,
    rev: number,
    report: BlueprintValidationReport,
  ): Promise<ValidationRunEntity>;
  getLatestValidationRun(
    institutionId: string,
    blueprintId: string,
  ): Promise<ValidationRunEntity | null>;
  getLayout(
    institutionId: string,
    blueprintId: string,
  ): Promise<Record<string, { x: number; y: number }>>;
  saveLayout(
    institutionId: string,
    blueprintId: string,
    positions: Record<string, { x: number; y: number }>,
  ): Promise<void>;
  getInstitutionName?(institutionId: string): Promise<string | null>;
}
