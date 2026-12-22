import type { HierarchyLevelKey } from './hierarchy.js';
import type { BlueprintDocumentState } from './types.js';

export type ResourceKind = 'faculty' | 'subjects' | 'rooms';
export type ResourceInheritanceStatus = 'INHERITED' | 'OVERRIDDEN' | 'DISABLED' | 'LOCAL';

export interface NodeResourceOverrideConfig {
  facultyIds?: string[];
  subjectIds?: string[];
  roomIds?: string[];
  disabledFacultyIds?: string[];
  disabledSubjectIds?: string[];
  disabledRoomIds?: string[];
  localOverrides?: Record<string, Record<string, unknown>>;
}

export interface ResolvedResourceEntry {
  id: string;
  status: ResourceInheritanceStatus;
  sourceNodeId: string;
  sourceLabel: string;
  localOverride?: Record<string, unknown>;
}

export interface ResolvedNodeResources {
  nodeId: string;
  nodeLevel: HierarchyLevelKey | null;
  faculty: ResolvedResourceEntry[];
  subjects: ResolvedResourceEntry[];
  rooms: ResolvedResourceEntry[];
  hasCircularRef: boolean;
}

export interface PropagationImpactSummary {
  parentNodeId: string;
  kind: ResourceKind;
  resourceId: string;
  action: 'add' | 'remove' | 'modify';
  affectedNodeIds: string[];
  affectedLabels: string[];
  conflictNodeLabels: string[];
}

function readNodeOverride(
  state: BlueprintDocumentState,
  nodeId: string,
): NodeResourceOverrideConfig {
  const raw = state.overrides?.[`nodeResources:${nodeId}`];
  if (!raw || typeof raw !== 'object') return {};
  return raw as NodeResourceOverrideConfig;
}

function buildAncestorChain(
  state: BlueprintDocumentState,
  nodeId: string,
): { chain: Array<{ id: string; label: string; level: HierarchyLevelKey }>; hasCircularRef: boolean } {
  const nodes = state.hierarchyNodes ?? [];
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const chain: Array<{ id: string; label: string; level: HierarchyLevelKey }> = [];
  const visited = new Set<string>();
  let hasCircularRef = false;

  let cur: string | null = nodeId;
  while (cur) {
    if (visited.has(cur)) {
      hasCircularRef = true;
      break;
    }
    visited.add(cur);
    if (cur === 'inst') {
      chain.unshift({ id: 'inst', label: 'Institution', level: 'institution' });
      break;
    }
    const hNode = byId.get(cur);
    if (hNode) {
      chain.unshift({ id: hNode.id, label: hNode.label, level: hNode.level });
      cur = hNode.parentId ?? 'inst';
      continue;
    }
    const sec = state.sections.find((s) => s.sectionId === cur);
    if (sec) {
      chain.unshift({ id: sec.sectionId, label: sec.name, level: 'section' });
      cur = 'inst';
      continue;
    }
    break;
  }

  return { chain, hasCircularRef };
}

function resolveKindForChain(
  state: BlueprintDocumentState,
  chain: Array<{ id: string; label: string; level: HierarchyLevelKey }>,
  kind: ResourceKind,
  targetNodeId: string,
): ResolvedResourceEntry[] {
  const map = new Map<string, ResolvedResourceEntry>();
  const addKey =
    kind === 'faculty' ? 'facultyIds' : kind === 'subjects' ? 'subjectIds' : 'roomIds';
  const disableKey =
    kind === 'faculty'
      ? 'disabledFacultyIds'
      : kind === 'subjects'
        ? 'disabledSubjectIds'
        : 'disabledRoomIds';

  for (const step of chain) {
    if (step.level === 'institution') continue;
    const cfg = readNodeOverride(state, step.id);
    const isTarget = step.id === targetNodeId;
    const added = Array.isArray(cfg[addKey]) ? (cfg[addKey] as string[]) : [];
    const disabled = Array.isArray(cfg[disableKey]) ? (cfg[disableKey] as string[]) : [];
    const localOverrides = cfg.localOverrides ?? {};

    // First inherit/add from this node
    for (const rid of added) {
      const existing = map.get(rid);
      if (!existing) {
        map.set(rid, {
          id: rid,
          status: isTarget ? 'LOCAL' : 'INHERITED',
          sourceNodeId: step.id,
          sourceLabel: step.label,
        });
      }
    }

    // Apply local overrides
    for (const [rid, patch] of Object.entries(localOverrides)) {
      const existing = map.get(rid);
      if (existing && patch && typeof patch === 'object') {
        map.set(rid, {
          ...existing,
          status: isTarget || existing.status === 'OVERRIDDEN' ? 'OVERRIDDEN' : existing.status,
          localOverride: { ...(existing.localOverride ?? {}), ...patch },
        });
      }
    }

    // Apply exclusions (DISABLED)
    for (const rid of disabled) {
      const existing = map.get(rid);
      if (existing) {
        map.set(rid, {
          ...existing,
          status: 'DISABLED',
        });
      }
    }
  }

  return Array.from(map.values());
}

/**
 * Resolves inherited, overridden, disabled, and local resource references for any node.
 * Prevents circular inheritance and never duplicates resource records.
 */
export function resolveNodeResources(
  state: BlueprintDocumentState,
  nodeId: string,
): ResolvedNodeResources {
  if (nodeId === 'inst') {
    return {
      nodeId,
      nodeLevel: 'institution',
      faculty: [],
      subjects: [],
      rooms: [],
      hasCircularRef: false,
    };
  }
  const { chain, hasCircularRef } = buildAncestorChain(state, nodeId);
  const target = chain[chain.length - 1];
  return {
    nodeId,
    nodeLevel: target?.level ?? null,
    faculty: resolveKindForChain(state, chain, 'faculty', nodeId),
    subjects: resolveKindForChain(state, chain, 'subjects', nodeId),
    rooms: resolveKindForChain(state, chain, 'rooms', nodeId),
    hasCircularRef,
  };
}

/**
 * Computes which descendant nodes are affected if a parent node adds, removes, or modifies a resource.
 */
export function computePropagationImpact(
  state: BlueprintDocumentState,
  parentNodeId: string,
  kind: ResourceKind,
  resourceId: string,
  action: 'add' | 'remove' | 'modify',
): PropagationImpactSummary {
  const nodes = state.hierarchyNodes ?? [];
  const childrenByParent = new Map<string, Array<{ id: string; label: string; level: HierarchyLevelKey }>>();
  for (const n of nodes) {
    const p = n.parentId ?? 'inst';
    const list = childrenByParent.get(p) ?? [];
    list.push({ id: n.id, label: n.label, level: n.level });
    childrenByParent.set(p, list);
  }

  const descendants: Array<{ id: string; label: string; level: HierarchyLevelKey }> = [];
  const queue = [...(childrenByParent.get(parentNodeId) ?? [])];
  const visited = new Set<string>([parentNodeId]);
  while (queue.length > 0) {
    const cur = queue.shift()!;
    if (visited.has(cur.id)) continue;
    visited.add(cur.id);
    descendants.push(cur);
    const kids = childrenByParent.get(cur.id);
    if (kids) queue.push(...kids);
  }

  const affectedNodeIds: string[] = [];
  const affectedLabels: string[] = [];
  const conflictNodeLabels: string[] = [];

  for (const desc of descendants) {
    const cfg = readNodeOverride(state, desc.id);
    const hasLocalOverride = Boolean(cfg.localOverrides?.[resourceId]);
    const isAllocatedInRoomPool =
      kind === 'rooms' &&
      (desc.level === 'section' || desc.level === 'batch') &&
      Array.isArray(cfg.roomIds) &&
      cfg.roomIds.includes(resourceId);

    if (action === 'remove' && isAllocatedInRoomPool) {
      conflictNodeLabels.push(desc.label);
    }

    if (action === 'modify' && hasLocalOverride) {
      // Child-specific override is preserved, not overwritten
      continue;
    }

    affectedNodeIds.push(desc.id);
    affectedLabels.push(desc.label);
  }

  return {
    parentNodeId,
    kind,
    resourceId,
    action,
    affectedNodeIds,
    affectedLabels,
    conflictNodeLabels,
  };
}

export function hasNodeResourceOverrides(state: BlueprintDocumentState, nodeId: string): boolean {
  if (nodeId === 'inst') return false;
  const cfg = readNodeOverride(state, nodeId);
  return Boolean(
    (cfg.disabledFacultyIds?.length ?? 0) > 0 ||
      (cfg.disabledSubjectIds?.length ?? 0) > 0 ||
      (cfg.disabledRoomIds?.length ?? 0) > 0 ||
      (cfg.localOverrides && Object.keys(cfg.localOverrides).length > 0) ||
      (cfg.facultyIds?.length ?? 0) > 0 ||
      (cfg.subjectIds?.length ?? 0) > 0 ||
      (cfg.roomIds?.length ?? 0) > 0,
  );
}
