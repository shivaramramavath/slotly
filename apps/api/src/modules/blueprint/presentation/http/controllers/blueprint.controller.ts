import {
  Body,
  Controller,
  ForbiddenException,
  Get,
  HttpCode,
  Inject,
  Param,
  Post,
  Put,
  Query,
  Req,
  Res,
} from '@nestjs/common';
import { SubmitBlueprintOpsSchema, type SubmitBlueprintOpsInput } from '@slotly/contracts';
import type { Request, Response } from 'express';
import { ZodValidationPipe } from '../../../../../shared/common/pipes/zod-validation.pipe.js';
import type { AuthPrincipal } from '../../../../auth/index.js';
import { CurrentPrincipal, RequireRole } from '../../../../auth/presentation/http/decorators/decorators.js';
import type { ResourceKind } from '@slotly/ops';
import type { ValidationSnapshot } from '@slotly/validation';
import { BlueprintGraphService } from '../../../application/use-cases/blueprint-graph/blueprint-graph.service.js';
import { BlueprintService } from '../../../application/services/blueprint.service.js';
import { ResourceManagementService } from '../../../application/use-cases/resource-management/resource-management.service.js';
import { RoomAllocationService } from '../../../domain/room-allocation.service.js';
import { BlueprintCacheService } from '../../../infrastructure/cache/blueprint-cache.service.js';
import { PROJECTS_TOKENS, type IProjectsRepository } from '../../../../projects/index.js';

@Controller('blueprints')
export class BlueprintController {
  constructor(
    @Inject(BlueprintService) private readonly blueprint: BlueprintService,
    @Inject(BlueprintGraphService) private readonly graph: BlueprintGraphService,
    @Inject(BlueprintCacheService) private readonly bpCache: BlueprintCacheService,
    @Inject(RoomAllocationService) private readonly roomAllocation: RoomAllocationService,
    @Inject(ResourceManagementService) private readonly resourceMgmt: ResourceManagementService,
    @Inject(PROJECTS_TOKENS.PROJECTS_REPO) private readonly projects: IProjectsRepository,
  ) {}

  private requireInst(principal: AuthPrincipal): string {
    if (!principal.institutionId) {
      throw new ForbiddenException({ code: 'TENANT_FORBIDDEN', message: 'No active institution' });
    }
    return principal.institutionId;
  }

  @RequireRole('DESIGNER')
  @Get(':id/graph')
  async getGraph(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id') id: string,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const graph = await this.graph.getCanvasGraph(this.requireInst(principal), id);
    res.setHeader('ETag', graph.etag);
    const ifNoneMatch = req.headers['if-none-match'];
    if (ifNoneMatch && ifNoneMatch === graph.etag) {
      res.status(304);
      return;
    }
    return graph;
  }

  @RequireRole('DESIGNER')
  @Get(':id/nodes/:nodeId')
  getNodeDetail(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id') id: string,
    @Param('nodeId') nodeId: string,
  ) {
    return this.graph.getNodeDetail(this.requireInst(principal), id, nodeId);
  }

  @RequireRole('DESIGNER')
  @Get(':id/nodes/:nodeId/rooms')
  async getNodeRooms(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id') id: string,
    @Param('nodeId') nodeId: string,
  ) {
    const instId = this.requireInst(principal);
    const bp = await this.blueprint.getBlueprint(instId, id);
    const snapshot = await this.projects.findLatestSnapshot(instId, bp.projectId);
    const snapRes: ValidationSnapshot = (snapshot?.resources as ValidationSnapshot | undefined) ?? {
      faculty: [],
      subjects: [],
      rooms: [],
    };
    return this.roomAllocation.getNodeRoomPoolView(bp.state, snapRes, nodeId);
  }

  @RequireRole('DESIGNER')
  @Get(':id/nodes/:nodeId/resources/resolved')
  getResolvedNodeResources(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id') id: string,
    @Param('nodeId') nodeId: string,
  ) {
    return this.resourceMgmt.getResolvedResources(this.requireInst(principal), id, nodeId);
  }

  @RequireRole('DESIGNER')
  @Post(':id/nodes/:nodeId/resources/impact')
  previewResourceImpact(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id') id: string,
    @Param('nodeId') nodeId: string,
    @Body()
    body: {
      kind: ResourceKind;
      resourceId: string;
      action: 'add' | 'remove' | 'modify';
    },
  ) {
    return this.resourceMgmt.previewPropagationImpact(
      this.requireInst(principal),
      id,
      nodeId,
      body.kind,
      body.resourceId,
      body.action,
    );
  }

  @RequireRole('DESIGNER')
  @Post(':id/nodes/:nodeId/resources/reset')
  resetNodeResources(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id') id: string,
    @Param('nodeId') nodeId: string,
  ) {
    return this.resourceMgmt.resetNodeToInherited(principal, this.requireInst(principal), id, nodeId);
  }

  @RequireRole('DESIGNER')
  @Get(':id/search')
  searchNodes(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id') id: string,
    @Query('q') q = '',
    @Query('level') level?: string,
  ) {
    return this.graph.searchNodes(this.requireInst(principal), id, q, level);
  }

  @RequireRole('DESIGNER')
  @Get(':id/cache-metrics')
  getCacheMetrics() {
    return this.bpCache.metrics;
  }

  @RequireRole('DESIGNER')
  @Get(':id')
  getBlueprint(@CurrentPrincipal() principal: AuthPrincipal, @Param('id') id: string) {
    return this.blueprint.getBlueprint(this.requireInst(principal), id);
  }

  @RequireRole('DESIGNER')
  @Get(':id/ops')
  listOps(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id') id: string,
    @Query('since') since?: string,
  ) {
    return this.blueprint.listOpsSince(this.requireInst(principal), id, Number(since ?? 0));
  }

  @RequireRole('DESIGNER')
  @Post(':id/ops')
  @HttpCode(200)
  submitOps(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(SubmitBlueprintOpsSchema)) body: SubmitBlueprintOpsInput,
  ) {
    return this.blueprint.submitOps(
      principal,
      this.requireInst(principal),
      id,
      body.baseRev,
      body.ops,
    );
  }

  @RequireRole('DESIGNER')
  @Post(':id/undo')
  @HttpCode(200)
  undo(@CurrentPrincipal() principal: AuthPrincipal, @Param('id') id: string) {
    return this.blueprint.undo(principal, this.requireInst(principal), id);
  }

  @RequireRole('DESIGNER')
  @Post(':id/redo')
  @HttpCode(200)
  redo(@CurrentPrincipal() principal: AuthPrincipal, @Param('id') id: string) {
    return this.blueprint.redo(principal, this.requireInst(principal), id);
  }

  @RequireRole('DESIGNER')
  @Post(':id/validate')
  @HttpCode(200)
  validate(@CurrentPrincipal() principal: AuthPrincipal, @Param('id') id: string) {
    return this.blueprint.validateBlueprint(this.requireInst(principal), id);
  }

  @RequireRole('DESIGNER')
  @Post(':id/auto-assign')
  @HttpCode(200)
  autoAssign(@CurrentPrincipal() principal: AuthPrincipal, @Param('id') id: string) {
    return this.blueprint.autoAssign(this.requireInst(principal), id);
  }

  @RequireRole('DESIGNER')
  @Get(':id/layout')
  getLayout(@CurrentPrincipal() principal: AuthPrincipal, @Param('id') id: string) {
    return this.blueprint.getLayout(this.requireInst(principal), id);
  }

  @RequireRole('DESIGNER')
  @Put(':id/layout')
  saveLayout(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id') id: string,
    @Body() body: { positions: Record<string, { x: number; y: number }> },
  ) {
    return this.blueprint.saveLayout(this.requireInst(principal), id, body.positions ?? {});
  }
}
