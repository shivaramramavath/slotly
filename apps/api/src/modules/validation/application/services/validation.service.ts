import { Inject, Injectable } from '@nestjs/common';
import { evaluateBlueprint } from '@slotly/validation';
import type { IClock } from '../../../../shared/application/interfaces/clock.port.js';
import type { IIdGenerator } from '../../../../shared/application/interfaces/id-generator.port.js';
import { CORE_TOKENS } from '../../../../shared/application/interfaces/tokens.js';
import { BlueprintService } from '../../../blueprint/application/services/blueprint.service.js';
import { ConstraintsService } from '../../../constraints/application/services/constraints.service.js';
import { ProjectsService } from '../../../projects/application/services/projects.service.js';
import type { ResolvedIssueEntry, ValidationRunEntity } from '../../domain/entities.js';
import { VALIDATION_TOKENS, type IValidationRunsRepository } from '../interfaces/validation.ports.js';

@Injectable()
export class ValidationService {
  constructor(
    @Inject(VALIDATION_TOKENS.REPO) private readonly repo: IValidationRunsRepository,
    @Inject(ProjectsService) private readonly projects: ProjectsService,
    @Inject(BlueprintService) private readonly blueprint: BlueprintService,
    @Inject(ConstraintsService) private readonly constraints: ConstraintsService,
    @Inject(CORE_TOKENS.ID_GEN) private readonly idGen: IIdGenerator,
    @Inject(CORE_TOKENS.CLOCK) private readonly clock: IClock,
  ) {}

  async runBlueprintValidation(
    institutionId: string,
    actorId: string,
    projectId: string,
  ): Promise<ValidationRunEntity> {
    const { project, snapshot } = await this.projects.getProject(institutionId, projectId);
    const [bp, cset, prev] = await Promise.all([
      this.blueprint.getBlueprint(institutionId, project.blueprintId),
      this.constraints.getProjectConstraints(institutionId, projectId),
      this.repo.findLatestByProject(institutionId, projectId, 'blueprint'),
    ]);

    if (!snapshot) {
      throw new Error(`Snapshot not found for project ${projectId}`);
    }
    const report = evaluateBlueprint(snapshot.resources, bp.state);
    const now = this.clock.now();

    const currentKeys = new Set(report.issues.map((i) => `${i.ruleId}::${i.message}`));
    const resolvedIssues: ResolvedIssueEntry[] = [];
    if (prev) {
      for (const oldIssue of prev.issues) {
        if (!currentKeys.has(`${oldIssue.ruleId}::${oldIssue.message}`)) {
          resolvedIssues.push({
            ruleId: oldIssue.ruleId,
            message: oldIssue.message,
            resolvedAt: now,
          });
        }
      }
    }

    const checksCount = Math.max(12, 12 + bp.state.sections.length * 4 + bp.state.subjects.length * 2);
    const failedChecks = report.blockingCount + report.warningCount;
    const passedCount = Math.max(0, checksCount - failedChecks);

    const run: ValidationRunEntity = {
      _id: this.idGen.nextId(),
      institutionId,
      projectId,
      stage: 'blueprint',
      blueprintRev: bp.state.rev,
      constraintVersion: cset.version,
      snapshotVersion: snapshot.snapshotVersion,
      checksCount,
      passedCount,
      blockingCount: report.blockingCount,
      warningCount: report.warningCount,
      infoCount: report.optionalCount,
      readinessPercent: report.readinessPercent,
      valid: report.valid,
      issues: report.issues,
      resolvedIssues,
      note: 'LATEST',
      triggeredBy: actorId,
      v: 1,
      deletedAt: null,
      createdAt: now,
      updatedAt: now,
    };

    return this.repo.create(run);
  }

  async recordRun(
    run: Omit<ValidationRunEntity, '_id' | 'v' | 'deletedAt' | 'createdAt' | 'updatedAt'>,
  ): Promise<ValidationRunEntity> {
    const now = this.clock.now();
    return this.repo.create({
      _id: this.idGen.nextId(),
      ...run,
      v: 1,
      deletedAt: null,
      createdAt: now,
      updatedAt: now,
    });
  }

  async getLatest(
    institutionId: string,
    projectId: string,
  ): Promise<{ run: ValidationRunEntity; isStale: boolean }> {
    const { project } = await this.projects.getProject(institutionId, projectId);
    const [latest, bp, cset] = await Promise.all([
      this.repo.findLatestByProject(institutionId, projectId, 'blueprint'),
      this.blueprint.getBlueprint(institutionId, project.blueprintId),
      this.constraints.getProjectConstraints(institutionId, projectId),
    ]);

    if (!latest) {
      const created = await this.runBlueprintValidation(institutionId, 'system', projectId);
      return { run: created, isStale: false };
    }

    const isStale =
      bp.state.rev > latest.blueprintRev || cset.version > latest.constraintVersion;

    return { run: latest, isStale };
  }

  async getHistory(institutionId: string, projectId: string): Promise<{
    runs: ValidationRunEntity[];
    resolvedIssues: ResolvedIssueEntry[];
    isStale: boolean;
    lastValidatedAt: Date | null;
  }> {
    const { project } = await this.projects.getProject(institutionId, projectId);
    const [runs, bp, cset] = await Promise.all([
      this.repo.listByProject(institutionId, projectId),
      this.blueprint.getBlueprint(institutionId, project.blueprintId),
      this.constraints.getProjectConstraints(institutionId, projectId),
    ]);

    const latestBp = runs.find((r) => r.stage === 'blueprint') ?? null;
    const isStale = latestBp
      ? bp.state.rev > latestBp.blueprintRev || cset.version > latestBp.constraintVersion
      : false;

    const resolvedIssues: ResolvedIssueEntry[] = [];
    for (const r of runs) {
      resolvedIssues.push(...r.resolvedIssues);
    }

    return {
      runs,
      resolvedIssues,
      isStale,
      lastValidatedAt: latestBp?.createdAt ?? null,
    };
  }
}
