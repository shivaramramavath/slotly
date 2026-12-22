import { LEVEL_ORDER, type HierarchyLevelConfig, type HierarchyLevelKey } from '@slotly/ops';
import type { CanvasGraphEdge, CanvasGraphNode } from '../api/canvas.api';

export type EdgeStyleMode = 'rounded-tree' | 'straight' | 'curved';

export interface EdgePathInput {
  sourceX: number;
  sourceY: number;
  targetX: number;
  targetY: number;
  busY?: number;
  radius?: number;
  mode?: EdgeStyleMode;
}

export interface EdgePathResult {
  path: string;
  labelX: number;
  labelY: number;
  statusSegmentPath: string;
  isFallbackCurve: boolean;
}

export function buildEdgePath({
  sourceX,
  sourceY,
  targetX,
  targetY,
  busY,
  radius = 14,
  mode = 'rounded-tree',
}: EdgePathInput): EdgePathResult {
  const dx = targetX - sourceX;
  const dy = targetY - sourceY;
  const midX = (sourceX + targetX) / 2;
  const midY = (sourceY + targetY) / 2;

  if (mode === 'straight') {
    const path = `M ${sourceX} ${sourceY} L ${targetX} ${targetY}`;
    const segStartY = targetY - Math.min(20, Math.max(8, Math.abs(dy) * 0.25));
    const segStartX =
      dy !== 0 ? targetX - ((targetX - sourceX) * (targetY - segStartY)) / dy : targetX;
    return {
      path,
      labelX: midX,
      labelY: midY,
      statusSegmentPath: `M ${segStartX} ${segStartY} L ${targetX} ${targetY}`,
      isFallbackCurve: false,
    };
  }

  // Fallback to smooth cubic bezier when explicitly curved or when target is not cleanly below source
  if (mode === 'curved' || dy <= 12) {
    const offset = Math.max(36, Math.abs(dy) * 0.45);
    const c1y = sourceY + offset;
    const c2y = targetY - offset;
    const path = `M ${sourceX} ${sourceY} C ${sourceX} ${c1y}, ${targetX} ${c2y}, ${targetX} ${targetY}`;
    return {
      path,
      labelX: midX,
      labelY: midY,
      statusSegmentPath: `M ${targetX} ${targetY - Math.min(18, Math.max(8, Math.abs(dy) * 0.2))} L ${targetX} ${targetY}`,
      isFallbackCurve: mode !== 'curved',
    };
  }

  // Straight vertical line when parent and child are aligned
  if (Math.abs(dx) < 1) {
    const path = `M ${sourceX} ${sourceY} L ${targetX} ${targetY}`;
    const accentStartY = Math.max(sourceY, targetY - 22);
    return {
      path,
      labelX: sourceX,
      labelY: midY,
      statusSegmentPath: `M ${targetX} ${accentStartY} L ${targetX} ${targetY}`,
      isFallbackCurve: false,
    };
  }

  // Rounded orthogonal tree connector with shared sibling busY
  const resolvedBusY =
    busY !== undefined
      ? Math.min(Math.max(busY, sourceY + 6), targetY - 6)
      : sourceY + dy * 0.5;

  const topSpan = Math.max(0, resolvedBusY - sourceY);
  const bottomSpan = Math.max(0, targetY - resolvedBusY);
  const halfDx = Math.abs(dx) / 2;
  const r = Math.max(0, Math.min(radius, topSpan, bottomSpan, halfDx));
  const dir = dx > 0 ? 1 : -1;

  const path = [
    `M ${sourceX} ${sourceY}`,
    `L ${sourceX} ${resolvedBusY - r}`,
    `Q ${sourceX} ${resolvedBusY} ${sourceX + dir * r} ${resolvedBusY}`,
    `L ${targetX - dir * r} ${resolvedBusY}`,
    `Q ${targetX} ${resolvedBusY} ${targetX} ${resolvedBusY + r}`,
    `L ${targetX} ${targetY}`,
  ].join(' ');

  const accentStartY = Math.max(resolvedBusY + r, targetY - 22);
  const statusSegmentPath = `M ${targetX} ${accentStartY} L ${targetX} ${targetY}`;

  return {
    path,
    labelX: midX,
    labelY: resolvedBusY,
    statusSegmentPath,
    isFallbackCurve: false,
  };
}

export function computeSkippedLevels(
  parentLevel: HierarchyLevelKey,
  childLevel: HierarchyLevelKey,
  configs: readonly HierarchyLevelConfig[],
): HierarchyLevelConfig[] {
  const startIdx = LEVEL_ORDER.indexOf(parentLevel);
  const endIdx = LEVEL_ORDER.indexOf(childLevel);
  if (startIdx < 0 || endIdx <= startIdx + 1) return [];

  const skippedKeys = LEVEL_ORDER.slice(startIdx + 1, endIdx);
  return skippedKeys
    .map((key) => configs.find((c) => c.key === key))
    .filter((cfg): cfg is HierarchyLevelConfig => Boolean(cfg && cfg.enabled && cfg.optional));
}

export function computeSelectedPathEdgeIds(
  edges: readonly CanvasGraphEdge[],
  nodes: readonly CanvasGraphNode[],
  selectedNodeId: string | null,
): Set<string> {
  const result = new Set<string>();
  if (!selectedNodeId) return result;

  const nodeById = new Map(nodes.map((n) => [n.id, n]));
  const edgeByPair = new Map(edges.map((e) => [`${e.source}->${e.target}`, e.id]));

  // Walk ancestors up to root
  let cur = nodeById.get(selectedNodeId);
  const visited = new Set<string>();
  while (cur && cur.parentId && !visited.has(cur.id)) {
    visited.add(cur.id);
    const edgeId = edgeByPair.get(`${cur.parentId}->${cur.id}`);
    if (edgeId) result.add(edgeId);
    cur = nodeById.get(cur.parentId);
  }

  // Direct outgoing child edges of the selected node
  for (const e of edges) {
    if (e.source === selectedNodeId) {
      result.add(e.id);
    }
  }

  return result;
}
