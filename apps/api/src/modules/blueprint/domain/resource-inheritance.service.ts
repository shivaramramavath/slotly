import { Injectable } from '@nestjs/common';
import {
  computePropagationImpact,
  hasNodeResourceOverrides,
  resolveNodeResources,
  type BlueprintDocumentState,
  type NodeResourceOverrideConfig,
  type PropagationImpactSummary,
  type ResolvedNodeResources,
  type ResourceKind,
} from '@slotly/ops';
import type { ValidationSnapshot } from '@slotly/validation';

export interface IResourceInheritanceService {
  resolve(state: BlueprintDocumentState, nodeId: string): ResolvedNodeResources;
  findChildrenWithOverrides(
    state: BlueprintDocumentState,
  ): Array<{ nodeId: string; label: string; level: string }>;
}

export interface IResourcePropagationService {
  previewImpact(
    state: BlueprintDocumentState,
    parentNodeId: string,
    kind: ResourceKind,
    resourceId: string,
    action: 'add' | 'remove' | 'modify',
  ): PropagationImpactSummary;
}

export interface IResourceOverrideService {
  buildSetOverrideOp(
    state: BlueprintDocumentState,
    nodeId: string,
    patch: Partial<NodeResourceOverrideConfig>,
  ): { key: string; value: NodeResourceOverrideConfig };
  buildResetOverrideOp(nodeId: string): { key: string; value: NodeResourceOverrideConfig };
}

export interface IResourceValidationService {
  validateResourceOperation(
    state: BlueprintDocumentState,
    snapshot: ValidationSnapshot | null,
    nodeId: string,
    kind: ResourceKind,
    resourceId: string,
    action: 'add' | 'remove' | 'disable' | 'override',
  ): { valid: boolean; reason?: string; warnings: string[] };
}

@Injectable()
export class ResourceInheritanceService implements IResourceInheritanceService {
  resolve(state: BlueprintDocumentState, nodeId: string): ResolvedNodeResources {
    return resolveNodeResources(state, nodeId);
  }

  findChildrenWithOverrides(
    state: BlueprintDocumentState,
  ): Array<{ nodeId: string; label: string; level: string }> {
    const out: Array<{ nodeId: string; label: string; level: string }> = [];
    for (const n of state.hierarchyNodes ?? []) {
      if (hasNodeResourceOverrides(state, n.id)) {
        out.push({ nodeId: n.id, label: n.label, level: n.level });
      }
    }
    return out;
  }
}

@Injectable()
export class ResourcePropagationService implements IResourcePropagationService {
  previewImpact(
    state: BlueprintDocumentState,
    parentNodeId: string,
    kind: ResourceKind,
    resourceId: string,
    action: 'add' | 'remove' | 'modify',
  ): PropagationImpactSummary {
    return computePropagationImpact(state, parentNodeId, kind, resourceId, action);
  }
}

@Injectable()
export class ResourceOverrideService implements IResourceOverrideService {
  buildSetOverrideOp(
    state: BlueprintDocumentState,
    nodeId: string,
    patch: Partial<NodeResourceOverrideConfig>,
  ): { key: string; value: NodeResourceOverrideConfig } {
    const key = `nodeResources:${nodeId}`;
    const existing = (state.overrides?.[key] as NodeResourceOverrideConfig | undefined) ?? {};
    return {
      key,
      value: {
        ...existing,
        ...patch,
      },
    };
  }

  buildResetOverrideOp(nodeId: string): { key: string; value: NodeResourceOverrideConfig } {
    return {
      key: `nodeResources:${nodeId}`,
      value: {},
    };
  }
}

@Injectable()
export class ResourceValidationService implements IResourceValidationService {
  validateResourceOperation(
    state: BlueprintDocumentState,
    snapshot: ValidationSnapshot | null,
    nodeId: string,
    kind: ResourceKind,
    resourceId: string,
    action: 'add' | 'remove' | 'disable' | 'override',
  ): { valid: boolean; reason?: string; warnings: string[] } {
    if (nodeId === 'inst') {
      return {
        valid: false,
        reason:
          'Institution nodes do not manage resources. Faculty, subjects, and rooms are managed by the Department and inherited by its academic descendants.',
        warnings: [],
      };
    }
    const resolved = resolveNodeResources(state, nodeId);
    if (resolved.nodeLevel === 'institution') {
      return {
        valid: false,
        reason:
          'Institution nodes do not manage resources. Resources are managed by the Department and inherited by its academic descendants.',
        warnings: [],
      };
    }
    if (resolved.hasCircularRef) {
      return { valid: false, reason: 'Circular hierarchy reference detected.', warnings: [] };
    }

    const warnings: string[] = [];
    if (kind === 'rooms' && action === 'add') {
      const level = resolved.nodeLevel;
      if (level !== 'department' && level !== 'section' && level !== 'batch') {
        return {
          valid: false,
          reason: `Cannot add room configuration at ${level ?? 'this'} level. Rooms are configured at Department (availability) or allocated at Section/Batch.`,
          warnings,
        };
      }
      if (snapshot) {
        const room = snapshot.rooms.find((r) => r.id === resourceId);
        if (!room || room.archived) {
          return { valid: false, reason: 'Room does not exist or is archived.', warnings };
        }
        if (room.type === 'faculty_room') {
          return { valid: false, reason: 'Faculty rooms cannot be added to teaching pools.', warnings };
        }
      }
    }

    if (action === 'remove') {
      const impact = computePropagationImpact(state, nodeId, kind, resourceId, 'remove');
      if (impact.conflictNodeLabels.length > 0) {
        warnings.push(
          `Removing this resource affects allocated rooms in: ${impact.conflictNodeLabels.join(', ')}.`,
        );
      }
    }

    return { valid: true, warnings };
  }
}
