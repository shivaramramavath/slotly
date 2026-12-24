import { BadRequestException, Inject, Injectable } from '@nestjs/common';
import type { ResourceKind } from '@slotly/ops';
import type { ValidationSnapshot } from '@slotly/validation';
import type { AuthPrincipal } from '../../../../auth/index.js';
import { PROJECTS_TOKENS, type IProjectsRepository } from '../../../../projects/index.js';
import {
  ResourceInheritanceService,
  ResourceOverrideService,
  ResourcePropagationService,
  ResourceValidationService,
} from '../../../domain/resource-inheritance.service.js';
import { BlueprintService } from '../../services/blueprint.service.js';

export interface IResourceManagementService {
  getResolvedResources(institutionId: string, blueprintId: string, nodeId: string): Promise<unknown>;
  previewPropagationImpact(
    institutionId: string,
    blueprintId: string,
    nodeId: string,
    kind: ResourceKind,
    resourceId: string,
    action: 'add' | 'remove' | 'modify',
  ): Promise<unknown>;
  resetNodeToInherited(
    principal: AuthPrincipal,
    institutionId: string,
    blueprintId: string,
    nodeId: string,
  ): Promise<unknown>;
}

@Injectable()
export class ResourceManagementService implements IResourceManagementService {
  constructor(
    @Inject(BlueprintService) private readonly blueprints: BlueprintService,
    @Inject(PROJECTS_TOKENS.PROJECTS_REPO) private readonly projects: IProjectsRepository,
    @Inject(ResourceInheritanceService) private readonly inheritance: ResourceInheritanceService,
    @Inject(ResourcePropagationService) private readonly propagation: ResourcePropagationService,
    @Inject(ResourceOverrideService) private readonly overrides: ResourceOverrideService,
    @Inject(ResourceValidationService) private readonly validation: ResourceValidationService,
  ) {}

  async getResolvedResources(institutionId: string, blueprintId: string, nodeId: string) {
    const bp = await this.blueprints.getBlueprint(institutionId, blueprintId);
    const resolved = this.inheritance.resolve(bp.state, nodeId);
    return {
      ...resolved,
      childrenWithOverrides: this.inheritance.findChildrenWithOverrides(bp.state),
    };
  }

  async previewPropagationImpact(
    institutionId: string,
    blueprintId: string,
    nodeId: string,
    kind: ResourceKind,
    resourceId: string,
    action: 'add' | 'remove' | 'modify',
  ) {
    const bp = await this.blueprints.getBlueprint(institutionId, blueprintId);
    const snapshot = await this.projects.findLatestSnapshot(institutionId, bp.projectId);
    const snapRes = (snapshot?.resources as ValidationSnapshot | undefined) ?? null;
    const validation = this.validation.validateResourceOperation(
      bp.state,
      snapRes,
      nodeId,
      kind,
      resourceId,
      action === 'modify' ? 'override' : action,
    );
    if (!validation.valid) {
      throw new BadRequestException({
        code: 'RESOURCE_VALIDATION_FAILED',
        message: validation.reason ?? 'Invalid resource operation',
      });
    }
    const impact = this.propagation.previewImpact(bp.state, nodeId, kind, resourceId, action);
    return {
      ...impact,
      warnings: validation.warnings,
    };
  }

  async resetNodeToInherited(
    principal: AuthPrincipal,
    institutionId: string,
    blueprintId: string,
    nodeId: string,
  ) {
    const bp = await this.blueprints.getBlueprint(institutionId, blueprintId);
    const resetPatch = this.overrides.buildResetOverrideOp(nodeId);
    return this.blueprints.submitOps(principal, institutionId, blueprintId, bp.rev, [
      {
        opId: `reset_${nodeId}_${Date.now()}`,
        schemaVersion: 1,
        timestamp: new Date().toISOString(),
        type: 'setProjectOverride',
        key: resetPatch.key,
        value: resetPatch.value,
      },
    ]);
  }
}
