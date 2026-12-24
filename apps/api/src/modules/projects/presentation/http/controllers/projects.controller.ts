import {
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  HttpCode,
  Inject,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { z } from 'zod';
import {
  CreateProjectSchema,
  ProjectListQuerySchema,
  RenameTemplateSchema,
  SaveAsTemplateSchema,
  type CreateProjectInput,
  type ProjectListQuery,
  type RenameTemplateInput,
  type SaveAsTemplateInput,
} from '@slotly/contracts';
import { ZodValidationPipe } from '../../../../../shared/common/pipes/zod-validation.pipe.js';
import type { AuthPrincipal } from '../../../../auth/index.js';
import { CurrentPrincipal, RequireRole } from '../../../../auth/presentation/http/decorators/decorators.js';
import { ProjectsService } from '../../../application/services/projects.service.js';

@Controller()
export class ProjectsController {
  constructor(@Inject(ProjectsService) private readonly projects: ProjectsService) {}

  private requireInst(principal: AuthPrincipal): string {
    if (!principal.institutionId) {
      throw new ForbiddenException({ code: 'TENANT_FORBIDDEN', message: 'No active institution' });
    }
    return principal.institutionId;
  }

  @RequireRole('DESIGNER')
  @Get('projects')
  listProjects(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Query(new ZodValidationPipe(ProjectListQuerySchema)) query: ProjectListQuery,
  ) {
    return this.projects.listProjects(this.requireInst(principal), query);
  }

  @RequireRole('DESIGNER')
  @Post('projects')
  createProject(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Body(new ZodValidationPipe(CreateProjectSchema)) body: CreateProjectInput,
  ) {
    return this.projects.createProject(this.requireInst(principal), principal.userId, body);
  }

  @RequireRole('DESIGNER')
  @Get('projects/:id')
  getProject(@CurrentPrincipal() principal: AuthPrincipal, @Param('id') id: string) {
    return this.projects.getProject(this.requireInst(principal), id);
  }

  @RequireRole('DESIGNER')
  @Post('projects/:id/snapshot-update')
  @HttpCode(200)
  applySnapshotUpdate(@CurrentPrincipal() principal: AuthPrincipal, @Param('id') id: string) {
    return this.projects.applySnapshotUpdate(principal, this.requireInst(principal), id);
  }

  @RequireRole('DESIGNER')
  @Patch('projects/:id')
  renameProject(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(z.object({ name: z.string().trim().min(1).max(120) }))) body: unknown,
  ) {
    const { name } = z.object({ name: z.string().trim().min(1).max(120) }).parse(body);
    return this.projects.renameProject(principal, this.requireInst(principal), id, name);
  }

  @RequireRole('DESIGNER')
  @Post('projects/:id/duplicate')
  duplicateProject(@CurrentPrincipal() principal: AuthPrincipal, @Param('id') id: string) {
    return this.projects.duplicateProject(principal, this.requireInst(principal), id);
  }

  @RequireRole('DESIGNER')
  @Post('projects/:id/archive')
  @HttpCode(200)
  archiveProject(@CurrentPrincipal() principal: AuthPrincipal, @Param('id') id: string) {
    return this.projects.archiveProject(principal, this.requireInst(principal), id);
  }

  @RequireRole('DESIGNER')
  @Get('templates')
  listTemplates(@CurrentPrincipal() principal: AuthPrincipal) {
    return this.projects.listTemplates(this.requireInst(principal));
  }

  @RequireRole('DESIGNER')
  @Post('templates')
  saveAsTemplate(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Body(new ZodValidationPipe(SaveAsTemplateSchema)) body: SaveAsTemplateInput,
  ) {
    return this.projects.saveAsTemplate(principal, this.requireInst(principal), body);
  }

  @RequireRole('DESIGNER')
  @Patch('templates/:id')
  renameTemplate(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(RenameTemplateSchema)) body: RenameTemplateInput,
  ) {
    return this.projects.renameTemplate(this.requireInst(principal), id, body);
  }

  @RequireRole('DESIGNER')
  @Delete('templates/:id')
  deleteTemplate(@CurrentPrincipal() principal: AuthPrincipal, @Param('id') id: string) {
    return this.projects.deleteTemplate(this.requireInst(principal), id);
  }
}
