import type { HierarchyLevelKey } from '@slotly/ops';
import type { CanvasGraphNode } from '../api/canvas.api';

export interface ClipboardNodeItem {
  originalId: string;
  level: Exclude<HierarchyLevelKey, 'institution'>;
  label: string;
  parentId: string | null;
  strength?: number;
  position: { x: number; y: number };
}

export interface CanvasClipboardPayload {
  copiedAt: number;
  nodes: ClipboardNodeItem[];
}

export function copyNodesToClipboard(
  selectedIds: readonly string[],
  allNodes: readonly CanvasGraphNode[],
  positions: Record<string, { x: number; y: number }>,
): CanvasClipboardPayload | null {
  const idSet = new Set(selectedIds);
  const items: ClipboardNodeItem[] = [];

  for (const n of allNodes) {
    if (!idSet.has(n.id) || n.id === 'inst' || n.level === 'institution') continue;
    items.push({
      originalId: n.id,
      level: n.level,
      label: n.label,
      parentId: n.parentId,
      strength: n.strength,
      position: positions[n.id] ?? { x: 120, y: 120 },
    });
  }

  if (items.length === 0) return null;
  return { copiedAt: Date.now(), nodes: items };
}

export interface PastePlanResult {
  ops: Array<Record<string, unknown>>;
  newPositions: Record<string, { x: number; y: number }>;
  createdIds: string[];
}

export function buildPasteOps(
  clipboard: CanvasClipboardPayload,
  existingNodes: readonly CanvasGraphNode[],
  existingPositions: Record<string, { x: number; y: number }>,
  offsetStep = 40,
): PastePlanResult {
  const existingIds = new Set(existingNodes.map((n) => n.id));
  const idMap = new Map<string, string>();
  const ts = Date.now();

  clipboard.nodes.forEach((item, idx) => {
    idMap.set(item.originalId, `${item.level}_paste_${ts}_${idx}`);
  });

  const ops: Array<Record<string, unknown>> = [];
  const newPositions: Record<string, { x: number; y: number }> = {};
  const createdIds: string[] = [];

  clipboard.nodes.forEach((item, idx) => {
    const newId = idMap.get(item.originalId)!;
    const mappedParent =
      item.parentId && idMap.has(item.parentId)
        ? idMap.get(item.parentId)!
        : item.parentId && existingIds.has(item.parentId)
          ? item.parentId
          : 'inst';

    const copyLabel = `${item.label} Copy`;
    if (item.level === 'section' && mappedParent === 'inst') {
      ops.push({
        type: 'addSection',
        sectionId: newId,
        name: copyLabel,
        strength: item.strength ?? 60,
      });
    } else {
      ops.push({
        type: 'addHierarchyNode',
        nodeId: newId,
        level: item.level,
        label: copyLabel,
        parentId: mappedParent,
        ...(item.strength ? { strength: item.strength } : {}),
      });
    }

    let x = Math.round(item.position.x + offsetStep);
    let y = Math.round(item.position.y + offsetStep);
    const hasOverlap = (cx: number, cy: number) =>
      Object.values(existingPositions).some(
        (p) => Math.abs(p.x - cx) < 24 && Math.abs(p.y - cy) < 24,
      );
    let guard = 0;
    while (hasOverlap(x, y) && guard < 6) {
      x += 28;
      y += 28;
      guard += 1;
    }
    newPositions[newId] = { x, y };
    createdIds.push(newId);
    void idx;
  });

  return { ops, newPositions, createdIds };
}
