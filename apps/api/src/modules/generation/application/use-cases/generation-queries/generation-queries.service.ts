import { Inject, Injectable } from '@nestjs/common';
import {
  DomainNotFoundError,
  DomainValidationError,
} from '../../../../../shared/domain/exceptions/domain.error.js';
import type { IAuditLog } from '../../../../../shared/application/interfaces/audit-log.port.js';
import type { ICache } from '../../../../../shared/application/interfaces/cache.port.js';
import type { IClock } from '../../../../../shared/application/interfaces/clock.port.js';
import type { IIdGenerator } from '../../../../../shared/application/interfaces/id-generator.port.js';
import type { IObjectStorage } from '../../../../../shared/application/interfaces/object-storage.port.js';
import { CORE_TOKENS } from '../../../../../shared/application/interfaces/tokens.js';
import type { GenerationRunEntity, TimetableDraftVersionEntity } from '../../../domain/entities.js';
import {
  GENERATION_TOKENS,
  type IGenerationCancelSignal,
  type IGenerationRunsRepository,
  type ITimetableVersionsRepository,
} from '../../interfaces/generation.ports.js';

@Injectable()
export class GenerationQueriesService {
  constructor(
    @Inject(GENERATION_TOKENS.REPO) private readonly repo: IGenerationRunsRepository,
    @Inject(GENERATION_TOKENS.TIMETABLE_VERSIONS_REPO)
    private readonly versionsRepo: ITimetableVersionsRepository,
    @Inject(GENERATION_TOKENS.CANCEL_SIGNAL)
    private readonly cancelSignal: IGenerationCancelSignal,
    @Inject(CORE_TOKENS.OBJECT_STORAGE) private readonly objectStorage: IObjectStorage,
    @Inject(CORE_TOKENS.CACHE) private readonly cache: ICache,
    @Inject(CORE_TOKENS.AUDIT_LOG) private readonly audit: IAuditLog,
    @Inject(CORE_TOKENS.ID_GEN) private readonly idGen: IIdGenerator,
    @Inject(CORE_TOKENS.CLOCK) private readonly clock: IClock,
  ) {}

  async getRun(institutionId: string, runId: string): Promise<GenerationRunEntity> {
    const cacheKey = `inst:${institutionId}:gen:run:${runId}`;
    const cached = await this.cache.get<GenerationRunEntity>(cacheKey);
    if (cached?.value) {
      return this.hydrateLargeAlternatives(cached.value);
    }
    const run = await this.repo.findById(institutionId, runId);
    if (!run) throw new DomainNotFoundError('Generation run not found');
    if (run.status === 'Completed' || run.status === 'Failed' || run.status === 'Cancelled') {
      await this.cache.upsert(cacheKey, run, 0, 86400);
    }
    return this.hydrateLargeAlternatives(run);
  }

  private async hydrateLargeAlternatives(run: GenerationRunEntity): Promise<GenerationRunEntity> {
    for (const alt of run.alternatives) {
      if (alt.cells.length === 0 && alt.cellsObjectKey) {
        const buf = await this.objectStorage.getObject(alt.cellsObjectKey);
        if (buf) {
          alt.cells = JSON.parse(buf.toString('utf8'));
        }
      }
    }
    return run;
  }

  listRuns(institutionId: string, projectId: string): Promise<GenerationRunEntity[]> {
    return this.repo.listByProject(institutionId, projectId);
  }

  listActiveRuns(institutionId: string): Promise<GenerationRunEntity[]> {
    return this.repo.listActiveByInstitution(institutionId);
  }

  async cancelRun(
    institutionId: string,
    actorId: string,
    runId: string,
  ): Promise<GenerationRunEntity> {
    const run = await this.repo.findById(institutionId, runId);
    if (!run) throw new DomainNotFoundError('Generation run not found');

    await this.cancelSignal.setCancel(runId);

    if (run.status === 'Queued' || run.status === 'Starting') {
      await this.repo.updateRun(institutionId, runId, {
        status: 'Cancelled',
        finishedAt: this.clock.now(),
        logs: [...run.logs, 'Run cancelled before solver execution.'],
      });
    }

    await this.audit.record({
      institutionId,
      actorId,
      actorRole: 'DESIGNER',
      action: 'generation.cancelled',
      targetType: 'generation_run',
      targetId: runId,
      metadata: { runCode: run.runCode },
    });

    return (await this.repo.findById(institutionId, runId))!;
  }

  async openOptionInEditor(
    institutionId: string,
    actorId: string,
    projectId: string,
    runId: string,
    optionId: string,
  ): Promise<TimetableDraftVersionEntity> {
    const run = await this.getRun(institutionId, runId);
    if (run.projectId !== projectId) {
      throw new DomainNotFoundError('Run does not belong to project');
    }
    if (run.partialResult || run.status !== 'Completed') {
      throw new DomainValidationError('Incomplete or failed runs cannot be opened in the Editor.');
    }

    const alt = run.alternatives.find(
      (a) => a.id === optionId || a.optionKey.toLowerCase() === optionId.toLowerCase(),
    );
    if (!alt) throw new DomainNotFoundError('Alternative option not found');
    if (!alt.valid) {
      throw new DomainValidationError(
        `Option ${alt.optionKey} breaks a hard rule and cannot be opened as publish-ready.`,
        'INVALID_ALTERNATIVE',
      );
    }

    const count = await this.versionsRepo.countByProject(institutionId, projectId);
    const vNum = count + 1;
    const now = this.clock.now();
    const draft = await this.versionsRepo.create({
      _id: this.idGen.nextId(),
      institutionId,
      projectId,
      versionNumber: vNum,
      label: `v${vNum} Draft`,
      status: 'Draft',
      rev: 0,
      sourceRunId: run._id,
      sourceOptionKey: alt.optionKey,
      cells: alt.cells,
      createdBy: actorId,
      v: 1,
      deletedAt: null,
      createdAt: now,
      updatedAt: now,
    });

    await this.audit.record({
      institutionId,
      actorId,
      actorRole: 'DESIGNER',
      action: 'timetable.draft_created',
      targetType: 'timetable_version',
      targetId: draft._id,
      metadata: { projectId, runCode: run.runCode, optionKey: alt.optionKey },
    });

    return draft;
  }
}
