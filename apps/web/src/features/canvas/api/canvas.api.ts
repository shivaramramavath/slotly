import type { BlueprintDocumentState, HierarchyLevelConfig, HierarchyLevelKey } from '@slotly/ops';
import type { RuleIssue } from '@slotly/validation';
import { apiFetch } from '@/shared/api/api-client';

export interface CanvasGraphNode {
  id: string;
  level: HierarchyLevelKey;
  label: string;
  summary: string;
  status: 'complete' | 'attention' | 'blocked';
  progress: number | null;
  blockingCount: number;
  warningCount: number;
  parentId: string | null;
  childCount: number;
  optional: boolean;
  strength?: number;
}

export interface CanvasGraphEdge {
  id: string;
  source: string;
  target: string;
  optional: boolean;
}

export interface CanvasPaletteItem extends HierarchyLevelConfig {
  count: number;
}

export interface CanvasGraphResponse {
  blueprintId: string;
  projectId: string;
  projectName: string;
  projectStatus: string;
  rev: number;
  etag: string;
  workflow: Array<{ key: string; label: string; status: 'done' | 'current' | 'pending' }>;
  levels: CanvasPaletteItem[];
  nodes: CanvasGraphNode[];
  edges: CanvasGraphEdge[];
  positions: Record<string, { x: number; y: number }>;
  collapsedNodeIds: string[];
  readiness: {
    percent: number;
    blocking: number;
    warnings: number;
    rev: number;
    stale: boolean;
  };
}

export interface CanvasNodeDetailResponse {
  node: CanvasGraphNode;
  subjects: BlueprintDocumentState['subjects'];
  issues: RuleIssue[];
  constraints: BlueprintDocumentState['advanced'];
}

export function fetchCanvasGraph(blueprintId: string): Promise<CanvasGraphResponse> {
  return apiFetch<CanvasGraphResponse>(`/blueprints/${blueprintId}/graph`);
}

export function fetchCanvasNodeDetail(
  blueprintId: string,
  nodeId: string,
): Promise<CanvasNodeDetailResponse> {
  return apiFetch<CanvasNodeDetailResponse>(`/blueprints/${blueprintId}/nodes/${nodeId}`);
}

export function saveCanvasLayout(
  blueprintId: string,
  positions: Record<string, { x: number; y: number }>,
): Promise<{ ok: boolean }> {
  return apiFetch<{ ok: boolean }>(`/blueprints/${blueprintId}/layout`, {
    method: 'PUT',
    body: { positions },
  });
}

export function validateCanvasBlueprint(blueprintId: string) {
  return apiFetch<{ rev: number; report: unknown }>(`/blueprints/${blueprintId}/validate`, {
    method: 'POST',
  });
}

export function saveCanvasAsTemplate(payload: {
  name: string;
  description?: string;
  projectId: string;
  includeConstraints?: boolean;
  includeResourceAssignments?: boolean;
}) {
  return apiFetch('/templates', {
    method: 'POST',
    body: payload,
  });
}
