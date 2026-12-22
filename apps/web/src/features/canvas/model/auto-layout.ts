import { LEVEL_ORDER, type HierarchyLevelKey } from '@slotly/ops';
import type { CanvasGraphEdge, CanvasGraphNode } from '../api/canvas.api';

const ROW_HEIGHT = 156;
const COL_WIDTH = 280;

export function computeTidyTreePositions(
  nodes: readonly CanvasGraphNode[],
): Record<string, { x: number; y: number }> {
  const byParent = new Map<string | null, CanvasGraphNode[]>();
  for (const n of nodes) {
    const arr = byParent.get(n.parentId) ?? [];
    arr.push(n);
    byParent.set(n.parentId, arr);
  }
  for (const arr of byParent.values()) {
    arr.sort((a, b) => {
      const levelDiff = LEVEL_ORDER.indexOf(a.level) - LEVEL_ORDER.indexOf(b.level);
      return levelDiff !== 0 ? levelDiff : a.label.localeCompare(b.label);
    });
  }

  const positions: Record<string, { x: number; y: number }> = {};
  const presentLevels = new Set(nodes.map((n) => n.level));
  const levelRow = new Map<HierarchyLevelKey, number>();
  let activeRow = 0;
  for (const lvl of LEVEL_ORDER) {
    if (presentLevels.has(lvl)) {
      levelRow.set(lvl, activeRow);
      activeRow += 1;
    }
  }

  let leafX = 60;

  function place(node: CanvasGraphNode): number {
    const children = byParent.get(node.id) ?? [];
    const y = (levelRow.get(node.level) ?? 0) * ROW_HEIGHT + 28;
    if (children.length === 0) {
      const x = leafX;
      leafX += COL_WIDTH;
      positions[node.id] = { x, y };
      return x;
    }
    const childXs = children.map((c) => place(c));
    const avgX = Math.round((childXs[0]! + childXs[childXs.length - 1]!) / 2);
    positions[node.id] = { x: avgX, y };
    return avgX;
  }

  const roots = byParent.get(null) ?? nodes.filter((n) => n.id === 'inst');
  for (const root of roots) {
    place(root);
  }
  return positions;
}

export function filterCollapsedSubtrees(
  nodes: readonly CanvasGraphNode[],
  edges: readonly CanvasGraphEdge[],
  collapsedIds: ReadonlySet<string>,
): { visibleNodes: CanvasGraphNode[]; visibleEdges: CanvasGraphEdge[] } {
  if (collapsedIds.size === 0) {
    return { visibleNodes: [...nodes], visibleEdges: [...edges] };
  }

  const byParent = new Map<string, string[]>();
  for (const n of nodes) {
    if (n.parentId) {
      const list = byParent.get(n.parentId) ?? [];
      list.push(n.id);
      byParent.set(n.parentId, list);
    }
  }

  const hidden = new Set<string>();
  const stack = [...collapsedIds];
  while (stack.length > 0) {
    const cur = stack.pop()!;
    for (const childId of byParent.get(cur) ?? []) {
      if (!hidden.has(childId)) {
        hidden.add(childId);
        stack.push(childId);
      }
    }
  }

  return {
    visibleNodes: nodes.filter((n) => !hidden.has(n.id)),
    visibleEdges: edges.filter((e) => !hidden.has(e.source) && !hidden.has(e.target)),
  };
}
