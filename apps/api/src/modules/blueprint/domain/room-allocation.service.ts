import { Injectable } from '@nestjs/common';
import {
  getEffectiveNodeRooms,
  type BlueprintDocumentState,
  type BlueprintOp,
  type HierarchyLevelKey,
} from '@slotly/ops';
import type { SnapshotRoom, ValidationSnapshot } from '@slotly/validation';

export type NodeRoomVisualState =
  | 'assigned'
  | 'inherited'
  | 'available'
  | 'unavailable'
  | 'conflict';

export interface NodeRoomEntry {
  roomId: string;
  name: string;
  type: string;
  capacity: number;
  equipment: string[];
  status: NodeRoomVisualState;
  capacityMatch: boolean;
  conflictReason?: string;
}

export interface NodeRoomPoolView {
  nodeId: string;
  nodeLevel: HierarchyLevelKey | null;
  eligibleForRooms: boolean;
  parentSectionId: string | null;
  ownRoomIds: string[];
  inheritedRoomIds: string[];
  effectiveRoomIds: string[];
  rooms: NodeRoomEntry[];
  issues: string[];
}

export interface RoomValidationDecision {
  allowed: boolean;
  code?: string;
  reason?: string;
  warnings: string[];
}

export interface IRoomAllocationService {
  isRoomEligibleLevel(level: string | null | undefined): boolean;
  resolveNodeLevel(state: BlueprintDocumentState, nodeId: string): HierarchyLevelKey | null;
  getNodeRoomPoolView(
    state: BlueprintDocumentState,
    snapshot: ValidationSnapshot,
    nodeId: string,
  ): NodeRoomPoolView;
  validateOp(
    state: BlueprintDocumentState,
    snapshot: ValidationSnapshot | null,
    op: BlueprintOp | Record<string, unknown>,
  ): RoomValidationDecision;
}

@Injectable()
export class RoomAllocationService implements IRoomAllocationService {
  isRoomEligibleLevel(level: string | null | undefined): boolean {
    return level === 'section' || level === 'batch';
  }

  resolveNodeLevel(state: BlueprintDocumentState, nodeId: string): HierarchyLevelKey | null {
    if (nodeId === 'inst') return 'institution';
    const node = (state.hierarchyNodes ?? []).find((n) => n.id === nodeId);
    if (node) return node.level;
    const sec = state.sections.find((s) => s.sectionId === nodeId);
    if (sec) return 'section';
    return null;
  }

  getNodeRoomPoolView(
    state: BlueprintDocumentState,
    snapshot: ValidationSnapshot,
    nodeId: string,
  ): NodeRoomPoolView {
    const nodeLevel = this.resolveNodeLevel(state, nodeId);
    const eligibleForRooms = this.isRoomEligibleLevel(nodeLevel);
    if (!eligibleForRooms) {
      return {
        nodeId,
        nodeLevel,
        eligibleForRooms: false,
        parentSectionId: null,
        ownRoomIds: [],
        inheritedRoomIds: [],
        effectiveRoomIds: [],
        rooms: [],
        issues: [],
      };
    }

    const pool = getEffectiveNodeRooms(state, nodeId);
    const hierarchyNodes = state.hierarchyNodes ?? [];
    const targetNode = hierarchyNodes.find((n) => n.id === nodeId);
    const targetSection = state.sections.find((s) => s.sectionId === nodeId);
    const requiredCapacity = targetNode?.strength ?? targetSection?.strength ?? 0;

    const totalSlots =
      (snapshot.workingDays?.length ?? 5) * (snapshot.periodsPerDay ?? 8);

    const roomsByOtherUnrelatedNodes = new Map<string, string[]>();
    const currentSecId =
      nodeLevel === 'section' ? nodeId : (pool.parentSectionId ?? nodeId);

    for (const n of hierarchyNodes) {
      if (n.id === nodeId) continue;
      if (n.level !== 'section' && n.level !== 'batch') continue;
      const otherPool = getEffectiveNodeRooms(state, n.id);
      const otherSecId = n.level === 'section' ? n.id : (otherPool.parentSectionId ?? n.id);
      if (otherSecId === currentSecId) continue;
      for (const rid of otherPool.ownRoomIds) {
        const list = roomsByOtherUnrelatedNodes.get(rid) ?? [];
        list.push(n.label);
        roomsByOtherUnrelatedNodes.set(rid, list);
      }
    }

    const ownSet = new Set(pool.ownRoomIds);
    const inheritedSet = new Set(pool.inheritedRoomIds);

    const rooms: NodeRoomEntry[] = snapshot.rooms
      .filter((r) => !r.archived && r.type !== 'faculty_room')
      .map((r: SnapshotRoom) => {
        const conflicts = roomsByOtherUnrelatedNodes.get(r.id) ?? [];
        const isFullyUnavailable =
          (r.unavailableSlots?.length ?? 0) >= totalSlots && totalSlots > 0;
        const capacityMatch = requiredCapacity <= 0 || r.capacity >= requiredCapacity;

        let status: NodeRoomVisualState = 'available';
        let conflictReason: string | undefined;

        if (ownSet.has(r.id)) {
          if (conflicts.length > 0) {
            status = 'conflict';
            conflictReason = `Also assigned to unrelated ${conflicts.join(', ')}`;
          } else if (isFullyUnavailable) {
            status = 'conflict';
            conflictReason = 'Room has no available time slots';
          } else {
            status = 'assigned';
          }
        } else if (inheritedSet.has(r.id)) {
          status = 'inherited';
        } else if (isFullyUnavailable) {
          status = 'unavailable';
          conflictReason = 'Room is unavailable across all slots';
        } else if (conflicts.length > 0) {
          status = 'conflict';
          conflictReason = `Reserved in ${conflicts.join(', ')}`;
        }

        return {
          roomId: r.id,
          name: r.name,
          type: r.type,
          capacity: r.capacity,
          equipment: r.equipment ?? [],
          status,
          capacityMatch,
          conflictReason,
        };
      });

    const issues: string[] = [];
    if (pool.effectiveRoomIds.length === 0) {
      issues.push('No rooms assigned to this node.');
    }
    const effectiveRooms = rooms.filter(
      (r) => ownSet.has(r.roomId) || inheritedSet.has(r.roomId),
    );
    if (
      requiredCapacity > 0 &&
      effectiveRooms.length > 0 &&
      !effectiveRooms.some((r) => r.capacityMatch)
    ) {
      issues.push(`No assigned room meets required capacity (${requiredCapacity}).`);
    }
    for (const r of effectiveRooms) {
      if (r.status === 'conflict' && r.conflictReason) {
        issues.push(`${r.name}: ${r.conflictReason}`);
      }
    }

    return {
      nodeId,
      nodeLevel,
      eligibleForRooms: true,
      parentSectionId: pool.parentSectionId,
      ownRoomIds: pool.ownRoomIds,
      inheritedRoomIds: pool.inheritedRoomIds,
      effectiveRoomIds: pool.effectiveRoomIds,
      rooms,
      issues,
    };
  }

  validateOp(
    state: BlueprintDocumentState,
    snapshot: ValidationSnapshot | null,
    op: BlueprintOp | Record<string, unknown>,
  ): RoomValidationDecision {
    const type = (op as { type?: string }).type;
    const warnings: string[] = [];

    if (type === 'assignRoom' || type === 'setFixedRoom') {
      return {
        allowed: false,
        code: 'ROOM_ASSIGNMENT_RESTRICTED',
        reason: 'Rooms can only be assigned to Section and Batch nodes.',
        warnings,
      };
    }

    if (type === 'setProjectOverride') {
      const key = (op as { key?: string }).key ?? '';
      const val = (op as { value?: unknown }).value as
        | { facultyIds?: unknown; subjectIds?: unknown; roomIds?: unknown }
        | undefined;
      if (key.startsWith('nodeResources:') && val && typeof val === 'object') {
        const targetNodeId = key.slice('nodeResources:'.length);
        const level = this.resolveNodeLevel(state, targetNodeId);
        if (
          level === 'institution' &&
          ((Array.isArray(val.facultyIds) && val.facultyIds.length > 0) ||
            (Array.isArray(val.subjectIds) && val.subjectIds.length > 0) ||
            (Array.isArray(val.roomIds) && val.roomIds.length > 0))
        ) {
          return {
            allowed: false,
            code: 'INSTITUTION_RESOURCES_FORBIDDEN',
            reason:
              'Institution nodes do not manage resources. Faculty, subjects, and rooms are managed by the Department.',
            warnings,
          };
        }
        if (Array.isArray(val.roomIds) && val.roomIds.length > 0) {
          if (level !== 'department' && !this.isRoomEligibleLevel(level)) {
            return {
              allowed: false,
              code: 'ROOM_ASSIGNMENT_RESTRICTED',
              reason: `Cannot assign rooms to ${level ?? 'this'} node. Rooms can only be configured at Department (inventory) or assigned to Section and Batch nodes.`,
              warnings,
            };
          }
        }
      }
    }

    if (type === 'assignNodeRoom' || type === 'removeNodeRoom') {
      const targetNodeId = (op as { nodeId: string }).nodeId;
      const roomId = (op as { roomId: string }).roomId;
      const level = this.resolveNodeLevel(state, targetNodeId);
      if (!this.isRoomEligibleLevel(level)) {
        return {
          allowed: false,
          code: 'ROOM_ASSIGNMENT_RESTRICTED',
          reason: `Cannot assign rooms to ${level ?? 'this'} node. Rooms can only be assigned to Section and Batch nodes.`,
          warnings,
        };
      }
      if (type === 'assignNodeRoom' && snapshot) {
        const room = snapshot.rooms.find((r) => r.id === roomId);
        if (!room || room.archived) {
          return {
            allowed: false,
            code: 'ROOM_NOT_AVAILABLE',
            reason: 'Selected room does not exist or is archived.',
            warnings,
          };
        }
        if (room.type === 'faculty_room') {
          return {
            allowed: false,
            code: 'ROOM_NOT_TEACHING',
            reason: `${room.name} is a faculty room and cannot be assigned for teaching.`,
            warnings,
          };
        }
        const poolView = this.getNodeRoomPoolView(state, snapshot, targetNodeId);
        const entry = poolView.rooms.find((r) => r.roomId === roomId);
        if (entry && !entry.capacityMatch) {
          warnings.push(`${room.name} capacity (${room.capacity}) is below node student strength.`);
        }
        if (entry?.status === 'conflict' && entry.conflictReason) {
          warnings.push(entry.conflictReason);
        }
      }
    }

    return { allowed: true, warnings };
  }
}
