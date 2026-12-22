import { LEVEL_ORDER, type HierarchyLevelKey } from '@slotly/ops';
import type { CanvasGraphNode, CanvasPaletteItem } from '../api/canvas.api';

export function pluralize(count: number, singular: string, plural = `${singular}s`): string {
  return `${count} ${count === 1 ? singular : plural}`;
}

export interface LevelBand {
  key: HierarchyLevelKey;
  label: string;
  optional: boolean;
  y: number;
  height: number;
}

export function computeLevelBands(
  nodes: readonly CanvasGraphNode[],
  positions: Record<string, { x: number; y: number }>,
  levels: readonly CanvasPaletteItem[],
): LevelBand[] {
  const levelMap = new Map(levels.map((l) => [l.key, l]));
  const ysByLevel = new Map<HierarchyLevelKey, number[]>();

  for (const n of nodes) {
    const pos = positions[n.id];
    if (!pos) continue;
    const arr = ysByLevel.get(n.level) ?? [];
    arr.push(pos.y);
    ysByLevel.set(n.level, arr);
  }

  const bands: LevelBand[] = [];
  for (const key of LEVEL_ORDER) {
    const ys = ysByLevel.get(key);
    const cfg = levelMap.get(key);
    if (!ys || ys.length === 0 || !cfg || !cfg.enabled) continue;
    const minY = Math.min(...ys);
    const maxY = Math.max(...ys);
    bands.push({
      key,
      label: cfg.label,
      optional: cfg.optional,
      y: minY - 18,
      height: Math.max(132, maxY - minY + 132),
    });
  }
  return bands;
}

export function buildNodeBreadcrumb(
  selectedNodeId: string | null,
  nodes: readonly CanvasGraphNode[],
): CanvasGraphNode[] {
  if (!selectedNodeId) return [];
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const chain: CanvasGraphNode[] = [];
  const visited = new Set<string>();
  let cur = byId.get(selectedNodeId);
  while (cur && !visited.has(cur.id)) {
    visited.add(cur.id);
    chain.unshift(cur);
    cur = cur.parentId ? byId.get(cur.parentId) : undefined;
  }
  return chain;
}
