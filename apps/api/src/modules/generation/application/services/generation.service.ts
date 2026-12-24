import {
  BadRequestException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { StartGenerationInput } from '@slotly/contracts';
import { AppConfigService } from '../../../../config/config.service.js';
import type { IAuditLog } from '../../../../shared/application/interfaces/audit-log.port.js';
import type { ICache } from '../../../../shared/application/interfaces/cache.port.js';
import type { IClock } from '../../../../shared/application/interfaces/clock.port.js';
import type { IIdGenerator } from '../../../../shared/application/interfaces/id-generator.port.js';
import type { IJobQueue } from '../../../../shared/application/interfaces/job-queue.port.js';
import type { IObjectStorage } from '../../../../shared/application/interfaces/object-storage.port.js';
import type { IOutbox } from '../../../../shared/application/interfaces/outbox.port.js';
import type { ISolver } from '../../../../shared/application/interfaces/solver.port.js';
import { CORE_TOKENS } from '../../../../shared/application/interfaces/tokens.js';
import { BlueprintService } from '../../../blueprint/application/services/blueprint.service.js';
import { ConstraintsService } from '../../../constraints/application/services/constraints.service.js';
import { ProjectsService } from '../../../projects/application/services/projects.service.js';
import { ValidationService } from '../../../validation/application/services/validation.service.js';
import type { GenerationRunEntity, TimetableDraftVersionEntity } from '../../domain/entities.js';
import {
  GENERATION_TOKENS,
  type IGenerationCancelSignal,
  type IGenerationProgressPublisher,
  type IGenerationRunsRepository,
  type ITimetableVersionsRepository,
} from '../interfaces/generation.ports.js';
import { buildInitialStages, executeGenerationPipeline } from '../use-cases/generation-pipeline/generation-pipeline.js';
import { GenerationQueriesService } from '../use-cases/generation-queries/generation-queries.service.js';

@Injectable()
export class GenerationService {
  constructor(
    @Inject(GENERATION_TOKENS.REPO) private readonly repo: IGenerationRunsRepository,
    @Inject(GENERATION_TOKENS.TIMETABLE_VERSIONS_REPO)
    private readonly versionsRepo: ITimetableVersionsRepository,
    @Inject(GENERATION_TOKENS.CANCEL_SIGNAL)
    private readonly cancelSignal: IGenerationCancelSignal,
    @Inject(GENERATION_TOKENS.PROGRESS_PUBLISHER)
    private readonly progressPublisher: IGenerationProgressPublisher,
    @Inject(ProjectsService) private readonly projects: ProjectsService,
    @Inject(BlueprintService) private readonly blueprint: BlueprintService,
    @Inject(ConstraintsService) private readonly constraints: ConstraintsService,
    @Inject(ValidationService) private readonly validation: ValidationService,
    @Inject(CORE_TOKENS.OUTBOX) private readonly outbox: IOutbox,
    @Inject(CORE_TOKENS.SOLVER) private readonly solver: ISolver,
    @Inject(CORE_TOKENS.OBJECT_STORAGE) private readonly objectStorage: IObjectStorage,
    @Inject(CORE_TOKENS.JOB_QUEUE) private readonly jobQueue: IJobQueue,
    @Inject(CORE_TOKENS.CACHE) private readonly cache: ICache,
    @Inject(CORE_TOKENS.AUDIT_LOG) private readonly audit: IAuditLog,
    @Inject(CORE_TOKENS.ID_GEN) private readonly idGen: IIdGenerator,
    @Inject(CORE_TOKENS.CLOCK) private readonly clock: IClock,
    @Inject(AppConfigService) private readonly config: AppConfigService,
    @Inject(GenerationQueriesService) private readonly queries: GenerationQueriesService,
  ) {}

  async startGeneration(
    institutionId: string,
    actorId: string,
    actorEmail: string,
    projectId: string,
    input: StartGenerationInput,
  ): Promise<GenerationRunEntity> {
    const valRun = await this.validation.runBlueprintValidation(institutionId, actorId, projectId);
    if (!valRun.valid) {
      throw new BadRequestException({
        code: 'GENERATION_BLOCKED',
        message: 'Generation is blocked by Blueprint validation errors.',
        issues: valRun.issues,
      });
    }

    const [{ project, snapshot }, cset, existingCount] = await Promise.all([
      this.projects.getProject(institutionId, projectId),
      this.constraints.getProjectConstraints(institutionId, projectId),
      this.repo.countByProject(institutionId, projectId),
    ]);
    const bp = await this.blueprint.getBlueprint(institutionId, project.blueprintId);
    if (!snapshot) {
      throw new NotFoundException('Active project snapshot not found');
    }

    const runCode = `R-${String(existingCount + 1).padStart(3, '0')}`;
    const now = this.clock.now();
    const run: GenerationRunEntity = {
      _id: this.idGen.nextId(),
      institutionId,
      projectId,
      projectName: project.name,
      runCode,
      status: 'Queued',
      overallProgress: 0,
      blueprintVersion: bp.state.rev,
      constraintVersion: cset.version,
      resourceSnapshotVersion: snapshot.snapshotVersion,
      snapshotHash: snapshot.hash,
      seed: input.seed ?? 42,
      alternativesRequested: input.alternatives,
      priorities: input.priorities,
      timeLimitMinutes: input.timeLimitMinutes,
      notifyInApp: input.notifyInApp,
      notifyEmail: input.notifyEmail,
      startedBy: actorId,
      startedByName: actorEmail,
      stages: buildInitialStages(),
      sectionStatuses: bp.state.sections.map((s) => ({
        sectionId: s.sectionId,
        name: s.name,
        status: 'PENDING',
      })),
      logs: [`Queued generation run ${runCode}`],
      alternatives: [],
      partialResult: false,
      partialAllocatedSections: [],
      partialFailedSections: [],
      startedAt: now,
      v: 1,
      deletedAt: null,
      createdAt: now,
      updatedAt: now,
    };

    const saved = await this.repo.create(run);

    await this.jobQueue.enqueue(
      'generation',
      'generation.run',
      {
        institutionId,
        projectId,
        runId: saved._id,
      },
      { jobId: saved._id },
    );

    await this.audit.record({
      institutionId,
      actorId,
      actorRole: 'DESIGNER',
      action: 'generation.started',
      targetType: 'generation_run',
      targetId: saved._id,
      metadata: { projectId, runCode },
    });

    return saved;
  }

  /**
   * Executes a queued run directly in-process (used by integration tests & synchronous fallback).
   */
  async executeRunSynchronously(
    institutionId: string,
    runId: string,
  ): Promise<GenerationRunEntity> {
    const run = await this.repo.findById(institutionId, runId);
    if (!run) throw new NotFoundException('Generation run not found');

    const [{ project, snapshot }, cset] = await Promise.all([
      this.projects.getProject(institutionId, run.projectId),
      this.constraints.getProjectConstraints(institutionId, run.projectId),
    ]);
    const bp = await this.blueprint.getBlueprint(institutionId, project.blueprintId);
    if (!snapshot) throw new NotFoundException('Project snapshot not found');

    return executeGenerationPipeline(
      {
        runsRepo: this.repo,
        solver: this.solver,
        objectStorage: this.objectStorage,
        cache: this.cache,
        clock: this.clock,
        cancelSignal: this.cancelSignal,
        progressPublisher: this.progressPublisher,
        redisUrl: this.config.redis.url,
        onCompleted: async (completed) => {
          const validCount = completed.alternatives.filter((a) => a.valid).length;
          await this.validation.recordRun({
            institutionId,
            projectId: completed.projectId,
            stage: 'candidate',
            blueprintRev: completed.blueprintVersion,
            constraintVersion: completed.constraintVersion,
            snapshotVersion: completed.resourceSnapshotVersion,
            checksCount: completed.alternatives.length,
            passedCount: validCount,
            blockingCount: completed.alternatives.length - validCount,
            warningCount: completed.alternatives.reduce((acc, a) => acc + a.warnings, 0),
            infoCount: 0,
            readinessPercent: validCount > 0 ? 100 : 0,
            valid: validCount > 0,
            issues: completed.alternatives.flatMap((a) => a.issues),
            resolvedIssues: [],
            note: `RUN ${completed.runCode}`,
            runRef: completed.runCode,
            triggeredBy: completed.startedBy,
          });
          if (completed.notifyEmail && completed.startedByName.includes('@')) {
            await this.outbox.enqueue(
              'email.send',
              {
                to: completed.startedByName,
                templateKey: 'generationFinished',
                params: {
                  runCode: completed.runCode,
                  projectName: completed.projectName,
                  validCount,
                },
              },
              institutionId,
            );
          }
        },
        onFailed: async (failed) => {
          if (failed.notifyEmail && failed.startedByName.includes('@')) {
            await this.outbox.enqueue(
              'email.send',
              {
                to: failed.startedByName,
                templateKey: 'generationFailed',
                params: {
                  runCode: failed.runCode,
                  projectName: failed.projectName,
                  reason: failed.failureDetail?.reason ?? 'Generation stopped unexpectedly.',
                },
              },
              institutionId,
            );
          }
        },
      },
      run,
      snapshot,
      bp.state,
      cset,
    );
  }

  getRun(institutionId: string, runId: string): Promise<GenerationRunEntity> {
    return this.queries.getRun(institutionId, runId);
  }

  listRuns(institutionId: string, projectId: string): Promise<GenerationRunEntity[]> {
    return this.queries.listRuns(institutionId, projectId);
  }

  listActiveRuns(institutionId: string): Promise<GenerationRunEntity[]> {
    return this.queries.listActiveRuns(institutionId);
  }

  cancelRun(institutionId: string, actorId: string, runId: string): Promise<GenerationRunEntity> {
    return this.queries.cancelRun(institutionId, actorId, runId);
  }

  openOptionInEditor(
    institutionId: string,
    actorId: string,
    projectId: string,
    runId: string,
    optionId: string,
  ): Promise<TimetableDraftVersionEntity> {
    return this.queries.openOptionInEditor(institutionId, actorId, projectId, runId, optionId);
  }
}
