import { canDropUnderParent, type HierarchyLevelConfig, type HierarchyLevelKey } from '@slotly/ops';
import type { CanvasGraphNode } from '../api/canvas.api';

const NODE_WIDTH = 224;
const NODE_HEIGHT = 96;

const ROOM_TYPE_LABELS: Record<string, string> = {
  classroom: 'Classroom',
  lecture_hall: 'Lecture hall',
  computer_lab: 'Computer lab',
  science_lab: 'Science lab',
  lab: 'Lab',
  seminar_hall: 'Seminar hall',
  auditorium: 'Auditorium',
  tutorial_room: 'Tutorial room',
  studio: 'Studio',
};

export function formatRoomType(rawType?: string | null): string {
  if (!rawType) return 'Any room';
  const normalized = rawType.trim().toLowerCase();
  if (ROOM_TYPE_LABELS[normalized]) {
    return ROOM_TYPE_LABELS[normalized];
  }
  return normalized
    .split('_')
    .filter(Boolean)
    .map((part, idx) => (idx === 0 ? part.charAt(0).toUpperCase() + part.slice(1) : part))
    .join(' ');
}

export function getFirstValidParent(
  nodes: readonly CanvasGraphNode[],
  childLevel: HierarchyLevelKey,
  configs: readonly HierarchyLevelConfig[],
): CanvasGraphNode | null {
  return nodes.find((n) => canDropUnderParent(childLevel, n.level, configs)) ?? null;
}

export function getLevelDisabledReason(
  level: HierarchyLevelConfig,
  count: number,
  nodes: readonly CanvasGraphNode[],
  configs: readonly HierarchyLevelConfig[],
): string | null {
  if (!level.enabled) return 'Disabled in institution structure';
  if (level.maxCount !== null && level.maxCount !== undefined && count >= level.maxCount) {
    return `Maximum ${level.maxCount} allowed`;
  }
  if (level.key === 'institution') return null;
  const hasValidParent = nodes.some((n) => canDropUnderParent(level.key, n.level, configs));
  if (!hasValidParent) {
    const parentLabels = level.allowedParents
      .map((pk) => configs.find((c) => c.key === pk)?.label ?? pk)
      .slice(0, 2);
    if (parentLabels.length === 0) return 'Enable a parent level first';
    return `Add ${parentLabels.join(' or ')} first`;
  }
  return null;
}

export function resolveDropParent(
  flowPoint: { x: number; y: number },
  nodes: readonly CanvasGraphNode[],
  positions: Record<string, { x: number; y: number }>,
  childLevel: HierarchyLevelKey,
  configs: readonly HierarchyLevelConfig[],
  selectedNodeId: string | null,
): { parent: CanvasGraphNode | null; reason: string | null } {
  const hitNode = nodes.find((n) => {
    const pos = positions[n.id];
    if (!pos) return false;
    return (
      flowPoint.x >= pos.x - 16 &&
      flowPoint.x <= pos.x + NODE_WIDTH + 16 &&
      flowPoint.y >= pos.y - 16 &&
      flowPoint.y <= pos.y + NODE_HEIGHT + 16
    );
  });

  if (hitNode) {
    if (canDropUnderParent(childLevel, hitNode.level, configs)) {
      return { parent: hitNode, reason: null };
    }
    return {
      parent: null,
      reason: `Cannot place ${childLevel} inside ${hitNode.level}`,
    };
  }

  if (selectedNodeId) {
    const selected = nodes.find((n) => n.id === selectedNodeId);
    if (selected && canDropUnderParent(childLevel, selected.level, configs)) {
      return { parent: selected, reason: null };
    }
  }

  const fallback = getFirstValidParent(nodes, childLevel, configs);
  if (fallback) {
    return { parent: fallback, reason: null };
  }

  return { parent: null, reason: `Add a valid parent level before adding ${childLevel}` };
}

export function computeNewChildPosition(
  parentPos: { x: number; y: number },
  siblingPositions: readonly { x: number; y: number }[],
): { x: number; y: number } {
  const y = parentPos.y + 138;
  if (siblingPositions.length === 0) {
    return { x: parentPos.x, y };
  }
  const maxX = Math.max(...siblingPositions.map((p) => p.x));
  return { x: maxX + 250, y };
}
