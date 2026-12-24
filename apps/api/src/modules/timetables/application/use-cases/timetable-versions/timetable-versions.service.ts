import { Inject, Injectable } from '@nestjs/common';
import type { SaveVersionInput } from '@slotly/contracts';
import type { TimetableGridCell } from '@slotly/ops';
import type { RuleIssue } from '@slotly/validation';
import {
  DomainNotFoundError,
  DomainValidationError,
} from '../../../../../shared/domain/exceptions/domain.error.js';
import type { IAuditLog } from '../../../../../shared/application/interfaces/audit-log.port.js';
import { CORE_TOKENS } from '../../../../../shared/application/interfaces/tokens.js';
import { BlueprintService } from '../../../../blueprint/application/services/blueprint.service.js';
import { ProjectsService } from '../../../../projects/application/services/projects.service.js';
import type { TimetableVersionEntity } from '../../../domain/entities.js';
import {
  TIMETABLES_TOKENS,
  type ITimetableVersionsStore,
  type ITimetableWorkbookExporter,
} from '../../interfaces/timetables.ports.js';

@Injectable()
export class TimetableVersionsService {
  constructor(
    @Inject(TIMETABLES_TOKENS.VERSIONS_REPO) private readonly versions: ITimetableVersionsStore,
    @Inject(ProjectsService) private readonly projects: ProjectsService,
    @Inject(BlueprintService) private readonly blueprint: BlueprintService,
    @Inject(CORE_TOKENS.AUDIT_LOG) private readonly audit: IAuditLog,
    @Inject(TIMETABLES_TOKENS.WORKBOOK_EXPORTER)
    private readonly exporter: ITimetableWorkbookExporter,
  ) {}

  async getVersion(institutionId: string, versionId: string): Promise<TimetableVersionEntity> {
    const v = await this.versions.findById(institutionId, versionId);
    if (!v) throw new DomainNotFoundError('Timetable version not found');
    return v;
  }

  async saveVersion(
    institutionId: string,
    actorId: string,
    check: {
      version: TimetableVersionEntity;
      valid: boolean;
      errors: number;
      warnings: number;
      info: number;
      issues: unknown[];
    },
    input: SaveVersionInput,
  ): Promise<TimetableVersionEntity> {
    if (!check.valid || check.errors > 0) {
      throw new DomainValidationError(
        'Cannot save a validated version while blocking errors exist.',
        'FINAL_VALIDATION_FAILED',
        check.issues,
      );
    }

    const draft = check.version;
    const count = await this.versions.countByProject(institutionId, draft.projectId);
    const nextNum = Math.max(draft.versionNumber, count + 1);
    const saved = await this.versions.create({
      institutionId,
      projectId: draft.projectId,
      versionNumber: nextNum,
      label: `v${nextNum} · ${input.name}`,
      name: input.name,
      note: input.note,
      status: 'Validated',
      sourceRunId: draft.sourceRunId,
      sourceOptionKey: draft.sourceOptionKey,
      rev: draft.rev,
      cells: draft.cells,
      validationSummary: {
        errors: check.errors,
        warnings: check.warnings,
        info: check.info,
        issues: check.issues as RuleIssue[],
      },
      createdBy: actorId,
    });

    await this.audit.record({
      institutionId,
      actorId,
      actorRole: 'DESIGNER',
      action: 'timetable.version_saved',
      targetType: 'timetable_version',
      targetId: saved._id,
      metadata: { projectId: draft.projectId, label: saved.label },
    });

    return saved;
  }

  async restoreVersion(
    institutionId: string,
    actorId: string,
    projectId: string,
    versionId: string,
  ): Promise<TimetableVersionEntity> {
    const src = await this.getVersion(institutionId, versionId);
    if (src.projectId !== projectId) throw new DomainNotFoundError('Version not in project');

    const count = await this.versions.countByProject(institutionId, projectId);
    const vNum = count + 1;
    return this.versions.create({
      institutionId,
      projectId,
      versionNumber: vNum,
      label: `v${vNum} Draft`,
      status: 'Draft',
      sourceRunId: src.sourceRunId,
      sourceOptionKey: src.sourceOptionKey,
      rev: 0,
      cells: src.cells.map((c) => ({ ...c })),
      createdBy: actorId,
    });
  }

  async diffVersions(
    institutionId: string,
    projectId: string,
    versionAId: string,
    versionBId: string,
  ): Promise<{ moved: number; facultyChanged: number; roomsChanged: number }> {
    const [vA, vB] = await Promise.all([
      this.getVersion(institutionId, versionAId),
      this.getVersion(institutionId, versionBId),
    ]);
    if (vA.projectId !== projectId || vB.projectId !== projectId) {
      throw new DomainNotFoundError('Version not in project');
    }

    const key = (c: TimetableGridCell) => `${c.sectionId}::${c.day}::${c.period}`;
    const mapB = new Map(vB.cells.map((c) => [key(c), c]));

    let moved = 0;
    let facultyChanged = 0;
    let roomsChanged = 0;

    for (const cA of vA.cells) {
      const cB = mapB.get(key(cA));
      if (!cB || cB.subjectId !== cA.subjectId) {
        moved++;
      } else {
        if (cB.facultyId !== cA.facultyId) facultyChanged++;
        if (cB.roomId !== cA.roomId) roomsChanged++;
      }
    }

    return { moved, facultyChanged, roomsChanged };
  }

  async exportWorkbook(
    institutionId: string,
    projectId: string,
    versionId: string,
  ): Promise<{ filename: string; buffer: Buffer }> {
    const version = await this.getVersion(institutionId, versionId);
    if (version.projectId !== projectId) throw new DomainNotFoundError('Version not in project');
    const { project, snapshot } = await this.projects.getProject(institutionId, projectId);
    const bp = await this.blueprint.getBlueprint(institutionId, project.blueprintId);

    return this.exporter.exportWorkbook({
      projectName: project.name,
      versionNumber: version.versionNumber,
      cells: version.cells,
      sectionNames: new Map(bp.state.sections.map((s) => [s.sectionId, s.name])),
      subjectNames: new Map((snapshot?.resources.subjects ?? []).map((s) => [s.id, s.name])),
      facultyNames: new Map((snapshot?.resources.faculty ?? []).map((f) => [f.id, f.name])),
      roomNames: new Map((snapshot?.resources.rooms ?? []).map((r) => [r.id, r.name])),
    });
  }
}
