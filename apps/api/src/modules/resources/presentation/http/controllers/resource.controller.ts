import {
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  Header,
  HttpCode,
  Inject,
  Param,
  Patch,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import {
  AvailabilityBulkActionSchema,
  CreateFacultySchema,
  CreateRoomSchema,
  CreateSubjectSchema,
  ExecuteImportSchema,
  ExportResourcesSchema,
  ResourceChangeDecisionSchema,
  ResourceKindSchema,
  ResourceListQuerySchema,
  StageCsvImportSchema,
  SubjectPickerQuerySchema,
  UpdateAvailabilitySchema,
  UpdateFacultyQualificationsSchema,
  UpdateFacultySchema,
  UpdateRoomSchema,
  UpdateSubjectSchema,
  type AvailabilityBulkAction,
  type CreateFacultyInput,
  type CreateRoomInput,
  type CreateSubjectInput,
  type ExecuteImportInput,
  type ExportResourcesInput,
  type ResourceChangeDecisionInput,
  type ResourceKind,
  type ResourceListQuery,
  type StageCsvImportInput,
  type SubjectPickerQuery,
  type UpdateAvailabilityInput,
  type UpdateFacultyInput,
  type UpdateFacultyQualificationsInput,
  type UpdateRoomInput,
  type UpdateSubjectInput,
} from '@slotly/contracts';
import { ZodValidationPipe } from '../../../../../shared/common/pipes/zod-validation.pipe.js';
import type { AuthPrincipal } from '../../../../auth/index.js';
import { CurrentPrincipal, RequireRole } from '../../../../auth/presentation/http/decorators/decorators.js';
import { ImportExportService } from '../../../application/use-cases/import-export/import-export.service.js';
import { ResourceQualificationService } from '../../../application/use-cases/resource-qualification/resource-qualification.service.js';
import { ResourceService } from '../../../application/services/resource.service.js';

@Controller('resources')
export class ResourceController {
  constructor(
    @Inject(ResourceService) private readonly resources: ResourceService,
    @Inject(ImportExportService) private readonly importExport: ImportExportService,
    @Inject(ResourceQualificationService)
    private readonly qualifications: ResourceQualificationService,
  ) {}

  private requireInst(principal: AuthPrincipal): string {
    if (!principal.institutionId) {
      throw new ForbiddenException({ code: 'TENANT_FORBIDDEN', message: 'No active institution' });
    }
    return principal.institutionId;
  }

  private parseKind(raw: string): ResourceKind {
    return ResourceKindSchema.parse(raw);
  }

  @RequireRole('DESIGNER')
  @Get('counts')
  counts(@CurrentPrincipal() principal: AuthPrincipal) {
    return this.resources.counts(this.requireInst(principal));
  }

  @RequireRole('DESIGNER')
  @Get('changes')
  listChanges(@CurrentPrincipal() principal: AuthPrincipal) {
    return this.resources.listChanges(this.requireInst(principal));
  }

  @RequireRole('DESIGNER')
  @Post('changes/:projectId/decide')
  @HttpCode(200)
  decideChange(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('projectId') projectId: string,
    @Body(new ZodValidationPipe(ResourceChangeDecisionSchema)) body: ResourceChangeDecisionInput,
  ) {
    return this.resources.decideChange(
      principal,
      this.requireInst(principal),
      projectId,
      body.decision,
    );
  }

  @RequireRole('DESIGNER')
  @Post('import/stage')
  stageImport(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Body(new ZodValidationPipe(StageCsvImportSchema)) body: StageCsvImportInput,
  ) {
    return this.importExport.stageCsv(principal, this.requireInst(principal), body);
  }

  @RequireRole('DESIGNER')
  @Get('import/:importId')
  getImportPreview(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('importId') importId: string,
  ) {
    return this.importExport.getPreview(this.requireInst(principal), importId);
  }

  @RequireRole('DESIGNER')
  @Post('import/execute')
  @HttpCode(200)
  executeImport(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Body(new ZodValidationPipe(ExecuteImportSchema)) body: ExecuteImportInput,
  ) {
    return this.importExport.executeImport(principal, this.requireInst(principal), body);
  }

  @RequireRole('DESIGNER')
  @Post('export')
  @HttpCode(200)
  @Header('Content-Type', 'text/csv; charset=utf-8')
  exportResources(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Body(new ZodValidationPipe(ExportResourcesSchema)) body: ExportResourcesInput,
  ) {
    return this.importExport.exportCsv(this.requireInst(principal), body);
  }

  @RequireRole('DESIGNER')
  @Get('faculty/check-id')
  checkFacultyId(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Query('facultyId') facultyId = '',
    @Query('excludeId') excludeId?: string,
  ) {
    return this.qualifications.checkFacultyIdAvailability(
      this.requireInst(principal),
      facultyId,
      excludeId,
    );
  }

  @RequireRole('DESIGNER')
  @Get('faculty/next-id')
  nextFacultyId(@CurrentPrincipal() principal: AuthPrincipal) {
    return this.qualifications.getNextFacultyIdSuggestion(this.requireInst(principal));
  }

  @RequireRole('DESIGNER')
  @Get('subjects/picker')
  subjectsPicker(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Query(new ZodValidationPipe(SubjectPickerQuerySchema)) query: SubjectPickerQuery,
  ) {
    return this.qualifications.listSubjectsForPicker(this.requireInst(principal), query);
  }

  @RequireRole('DESIGNER')
  @Get('faculty/:id/detail')
  facultyDetail(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id') id: string,
  ) {
    return this.qualifications.getFacultyDetail(this.requireInst(principal), id);
  }

  @RequireRole('DESIGNER')
  @Post('faculty/:id/qualification-impact')
  @HttpCode(200)
  qualificationImpact(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id') id: string,
    @Body() body: { removedSubjectIds?: string[] },
  ) {
    return this.qualifications.getRemovalImpact(
      this.requireInst(principal),
      id,
      Array.isArray(body?.removedSubjectIds) ? body.removedSubjectIds : [],
    );
  }

  @RequireRole('DESIGNER')
  @Put('faculty/:id/qualifications')
  updateQualifications(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(UpdateFacultyQualificationsSchema))
    body: UpdateFacultyQualificationsInput,
  ) {
    return this.qualifications.updateQualifications(
      principal,
      this.requireInst(principal),
      id,
      body.qualifiedSubjectIds,
      body.expectedV,
    );
  }

  @RequireRole('DESIGNER')
  @Post('faculty')
  createFaculty(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Body(new ZodValidationPipe(CreateFacultySchema)) body: CreateFacultyInput,
  ) {
    return this.resources.createFaculty(principal, this.requireInst(principal), body);
  }

  @RequireRole('DESIGNER')
  @Post('subject')
  createSubject(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Body(new ZodValidationPipe(CreateSubjectSchema)) body: CreateSubjectInput,
  ) {
    return this.resources.createSubject(principal, this.requireInst(principal), body);
  }

  @RequireRole('DESIGNER')
  @Post('room')
  createRoom(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Body(new ZodValidationPipe(CreateRoomSchema)) body: CreateRoomInput,
  ) {
    return this.resources.createRoom(principal, this.requireInst(principal), body);
  }

  @RequireRole('DESIGNER')
  @Patch('faculty/:id')
  updateFaculty(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(UpdateFacultySchema)) body: UpdateFacultyInput,
  ) {
    return this.resources.updateFaculty(principal, this.requireInst(principal), id, body);
  }

  @RequireRole('DESIGNER')
  @Patch('subject/:id')
  updateSubject(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(UpdateSubjectSchema)) body: UpdateSubjectInput,
  ) {
    return this.resources.updateSubject(principal, this.requireInst(principal), id, body);
  }

  @RequireRole('DESIGNER')
  @Post('subject/:id/duplicate')
  @HttpCode(201)
  duplicateSubject(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id') id: string,
  ) {
    return this.resources.duplicateSubject(principal, this.requireInst(principal), id);
  }

  @RequireRole('DESIGNER')
  @Patch('room/:id')
  updateRoom(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(UpdateRoomSchema)) body: UpdateRoomInput,
  ) {
    return this.resources.updateRoom(principal, this.requireInst(principal), id, body);
  }

  @RequireRole('DESIGNER')
  @Get(':kind/paged')
  listPaged(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('kind') kind: string,
    @Query() rawQuery: Record<string, string | undefined>,
  ) {
    const q: ResourceListQuery = ResourceListQuerySchema.parse(rawQuery);
    return this.resources.listPaginated(this.requireInst(principal), this.parseKind(kind), q);
  }

  @RequireRole('DESIGNER')
  @Get(':kind')
  list(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('kind') kind: string,
    @Query('search') search?: string,
    @Query('department') department?: string,
    @Query('type') type?: string,
    @Query('building') building?: string,
    @Query('includeArchived') includeArchived?: string,
  ) {
    return this.resources.list(this.requireInst(principal), this.parseKind(kind), {
      search,
      department,
      type,
      building,
      includeArchived: includeArchived === 'true',
    });
  }

  @RequireRole('DESIGNER')
  @Get(':kind/:id')
  getOne(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('kind') kind: string,
    @Param('id') id: string,
  ) {
    return this.resources.getById(this.requireInst(principal), this.parseKind(kind), id);
  }

  @RequireRole('DESIGNER')
  @Get(':kind/:id/usage')
  getUsage(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('kind') kind: string,
    @Param('id') id: string,
  ) {
    return this.resources.getUsage(this.requireInst(principal), this.parseKind(kind), id);
  }

  @RequireRole('DESIGNER')
  @Put(':kind/:id/availability')
  updateAvailability(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('kind') kind: string,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(UpdateAvailabilitySchema)) body: UpdateAvailabilityInput,
  ) {
    const parsed = kind === 'room' ? 'room' : 'faculty';
    return this.resources.updateAvailability(
      principal,
      this.requireInst(principal),
      parsed,
      id,
      body,
    );
  }

  @RequireRole('DESIGNER')
  @Post(':kind/:id/availability/bulk')
  @HttpCode(200)
  bulkAvailability(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('kind') kind: string,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(AvailabilityBulkActionSchema)) body: AvailabilityBulkAction,
  ) {
    const parsed = kind === 'room' ? 'room' : 'faculty';
    return this.resources.applyAvailabilityBulk(
      principal,
      this.requireInst(principal),
      parsed,
      id,
      body,
    );
  }

  @RequireRole('DESIGNER')
  @Post(':kind/:id/archive')
  @HttpCode(200)
  archive(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('kind') kind: string,
    @Param('id') id: string,
  ) {
    return this.resources.archive(principal, this.requireInst(principal), this.parseKind(kind), id);
  }

  @RequireRole('DESIGNER')
  @Post(':kind/:id/restore')
  @HttpCode(200)
  restore(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('kind') kind: string,
    @Param('id') id: string,
  ) {
    return this.resources.restore(principal, this.requireInst(principal), this.parseKind(kind), id);
  }

  @RequireRole('DESIGNER')
  @Delete(':kind/:id')
  hardDelete(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('kind') kind: string,
    @Param('id') id: string,
  ) {
    return this.resources.hardDelete(
      principal,
      this.requireInst(principal),
      this.parseKind(kind),
      id,
    );
  }
}
