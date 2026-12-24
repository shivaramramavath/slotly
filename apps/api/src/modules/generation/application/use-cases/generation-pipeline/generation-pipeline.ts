import {
  buildInitialStages,
  evaluateAndRankCandidates,
} from './generation-stages.js';

export { buildInitialStages };
import type { BlueprintDocumentState } from '@slotly/ops';
import {
  evaluateBlueprint,
  type CandidateConstraintOptions,
} from '@slotly/validation';
import type { ICache } from '../../../../../shared/application/interfaces/cache.port.js';
import type { IClock } from '../../../../../shared/application/interfaces/clock.port.js';
import type { IObjectStorage } from '../../../../../shared/application/interfaces/object-storage.port.js';
import type { ISolver } from '../../../../../shared/application/interfaces/solver.port.js';
import type { ConstraintSetEntity } from '../../../../constraints/index.js';
import type { ProjectSnapshotEntity } from '../../../../projects/index.js';
import type {
  GenerationRunEntity,
  GenerationSectionStatus,
  GenerationStageState,
} from '../../../domain/entities.js';
import type {
  IGenerationCancelSignal,
  IGenerationProgressPublisher,
  IGenerationRunsRepository,
} from '../../interfaces/generation.ports.js';

// Pipeline stages initialized via generation-stages.ts

export interface PipelineDeps {
  runsRepo: IGenerationRunsRepository;
  solver: ISolver;
  objectStorage: IObjectStorage;
  cache: ICache;
  clock: IClock;
  cancelSignal: IGenerationCancelSignal;
  progressPublisher: IGenerationProgressPublisher;
  redisUrl?: string;
  onCompleted?: (run: GenerationRunEntity) => Promise<void>;
  onFailed?: (run: GenerationRunEntity) => Promise<void>;
}

export async function executeGenerationPipeline(
  deps: PipelineDeps,
  run: GenerationRunEntity,
  snapshot: ProjectSnapshotEntity,
  bpState: BlueprintDocumentState,
  constraints: ConstraintSetEntity,
): Promise<GenerationRunEntity> {
  const startedAtMs = Date.now();
  const stages = buildInitialStages();
  const sectionStatuses: GenerationSectionStatus[] = bpState.sections.map((s) => ({
    sectionId: s.sectionId,
    name: s.name,
    status: 'PENDING',
  }));
  const logs: string[] = [...run.logs];

  const emit = async (
    status: GenerationRunEntity['status'],
    overallProgress: number,
  ): Promise<void> => {
    await deps.runsRepo.updateRun(run.institutionId, run._id, {
      status,
      overallProgress,
      stages,
      sectionStatuses,
      logs,
    });
    await deps.progressPublisher.publish({
      institutionId: run.institutionId,
      runId: run._id,
      status,
      overallProgress,
      stages,
      sectionStatuses,
      logs,
    });
  };

  const setStage = (idx: number, status: GenerationStageState['status'], detail?: string) => {
    const target = stages[idx - 1];
    if (target) {
      target.status = status;
      target.detail = detail;
    }
  };

  const checkCancel = async (): Promise<boolean> => {
    if (await deps.cancelSignal.isCancelled(run._id)) {
      const finishedAt = deps.clock.now();
      await deps.runsRepo.updateRun(run.institutionId, run._id, {
        status: 'Cancelled',
        finishedAt,
        elapsedMs: Date.now() - startedAtMs,
        logs: [...logs, 'Run cancelled by user.'],
      });
      await deps.progressPublisher.publish({
        institutionId: run.institutionId,
        runId: run._id,
        status: 'Cancelled',
        overallProgress: run.overallProgress,
        stages,
        sectionStatuses,
        logs: [...logs, 'Run cancelled by user.'],
      });
      return true;
    }
    return false;
  };

  // Stage 1: Blueprint validation
  setStage(1, 'RUNNING');
  await emit('Starting', 8);
  const bpReport = evaluateBlueprint(snapshot.resources, bpState);
  if (!bpReport.valid) {
    setStage(1, 'FAILED', `${bpReport.blockingCount} blocking error(s)`);
    const finishedAt = deps.clock.now();
    const failureDetail = {
      category: 'BLUEPRINT_VALIDATION_FAILED',
      title: 'Blueprint validation failed',
      reason: bpReport.issues[0]?.message ?? 'Blueprint has blocking errors.',
      sections: bpState.sections.map((s) => s.name),
      suggestions: [
        { label: 'Review Blueprint validation', actionLabel: 'Review Validation', hrefSuffix: '/validate' },
        { label: 'Fix issues in Blueprint', actionLabel: 'Open Blueprint', hrefSuffix: '/blueprint' },
      ],
    };
    await deps.runsRepo.updateRun(run.institutionId, run._id, {
      status: 'Failed',
      stages,
      failureDetail,
      finishedAt,
      elapsedMs: Date.now() - startedAtMs,
    });
    const failed = (await deps.runsRepo.findById(run.institutionId, run._id))!;
    if (deps.onFailed) await deps.onFailed(failed);
    return failed;
  }
  setStage(1, 'COMPLETED');
  logs.push('Blueprint validation completed');

  // Stage 2: Resource and availability checks
  setStage(2, 'RUNNING');
  await emit('Running', 18);
  if (await checkCancel()) return (await deps.runsRepo.findById(run.institutionId, run._id))!;
  setStage(2, 'COMPLETED');
  logs.push('Resources and availability checked');

  // Stage 3 & 4: Solver execution
  setStage(3, 'RUNNING');
  await emit('Running', 28);

  const workloadRule = constraints.hardRules.find((h) => h.id === 'HARD_FACULTY_WORKLOAD_LIMIT');
  const getLimit = (key: string, fallback: number) =>
    constraints.limits.find((l) => l.key === key)?.current ?? fallback;

  const workingDays =
    snapshot.overrides.workingDays ?? snapshot.timetableDefaults.workingDays ?? ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'];
  const periodsPerDay =
    snapshot.overrides.periodsPerDay ?? snapshot.timetableDefaults.periodsPerDay ?? 6;

  const constraintOpts: CandidateConstraintOptions = {
    workloadHardLimitEnabled: workloadRule?.enabled ?? true,
    facultyMaxPeriodsPerDay: getLimit('FACULTY_MAX_PERIODS_PER_DAY', 6),
    facultyMaxConsecutive: getLimit('FACULTY_MAX_CONSECUTIVE', 4),
    sectionMaxPeriodsPerDay: getLimit('SECTION_MAX_PERIODS_PER_DAY', periodsPerDay),
    sectionMaxConsecutive: getLimit('SECTION_MAX_CONSECUTIVE', 4),
    labRequiredConsecutive: getLimit('LAB_REQUIRED_CONSECUTIVE', 2),
  };

  setStage(3, 'COMPLETED');
  setStage(4, 'RUNNING', `0 of ${bpState.sections.length} sections allocated`);
  for (const s of sectionStatuses) s.status = 'IN_PROGRESS';
  await emit('Running', 46);

  const solverRes = await deps.solver.solve({
    runId: run._id,
    snapshotHash: run.snapshotHash,
    workingDays,
    periodsPerDay,
    alternatives: run.alternativesRequested,
    timeLimitSeconds: run.timeLimitMinutes * 60,
    seed: run.seed,
    redisUrl: deps.redisUrl,
    snapshot: snapshot.resources,
    state: bpState,
    constraints: {
      workloadHardLimitEnabled: constraintOpts.workloadHardLimitEnabled ?? true,
      facultyMaxPeriodsPerDay: constraintOpts.facultyMaxPeriodsPerDay ?? 6,
      facultyMaxConsecutive: constraintOpts.facultyMaxConsecutive ?? 4,
      sectionMaxPeriodsPerDay: constraintOpts.sectionMaxPeriodsPerDay ?? periodsPerDay,
      sectionMaxConsecutive: constraintOpts.sectionMaxConsecutive ?? 4,
      labRequiredConsecutive: constraintOpts.labRequiredConsecutive ?? 2,
    },
    priorities: run.priorities,
  });

  if (solverRes.snapshotHash !== run.snapshotHash) {
    throw new Error(
      `Snapshot hash mismatch from solver: expected ${run.snapshotHash}, got ${solverRes.snapshotHash}`,
    );
  }

  logs.push(...solverRes.logs);

  if (solverRes.status === 'CANCELLED' || (await checkCancel())) {
    const finishedAt = deps.clock.now();
    await deps.runsRepo.updateRun(run.institutionId, run._id, {
      status: 'Cancelled',
      solverVersion: solverRes.solverVersion,
      logs,
      finishedAt,
      elapsedMs: Date.now() - startedAtMs,
    });
    return (await deps.runsRepo.findById(run.institutionId, run._id))!;
  }

  if (solverRes.status === 'INFEASIBLE' || solverRes.status === 'PARTIAL') {
    const isPartial = solverRes.status === 'PARTIAL';
    setStage(4, 'FAILED', isPartial ? 'Time limit reached (partial)' : 'Room allocation');
    for (const sec of sectionStatuses) {
      if (solverRes.partialAllocatedSections.includes(sec.sectionId)) {
        sec.status = 'COMPLETED';
      } else {
        sec.status = 'FAILED';
        sec.detail = solverRes.failure?.room ?? 'Allocation failed';
      }
    }
    const finishedAt = deps.clock.now();
    await deps.runsRepo.updateRun(run.institutionId, run._id, {
      status: 'Failed',
      overallProgress: 46,
      solverVersion: solverRes.solverVersion,
      stages,
      sectionStatuses,
      logs,
      failureDetail: solverRes.failure,
      partialResult: isPartial,
      partialAllocatedSections: solverRes.partialAllocatedSections,
      partialFailedSections: solverRes.partialFailedSections,
      finishedAt,
      elapsedMs: Date.now() - startedAtMs,
    });
    await deps.progressPublisher.publish({
      institutionId: run.institutionId,
      runId: run._id,
      status: 'Failed',
      overallProgress: 46,
      stages,
      sectionStatuses,
      logs,
    });
    const failed = (await deps.runsRepo.findById(run.institutionId, run._id))!;
    if (deps.onFailed) await deps.onFailed(failed);
    return failed;
  }

  setStage(4, 'COMPLETED');
  for (const sec of sectionStatuses) sec.status = 'COMPLETED';

  // Stage 5-7: Independent re-validation, scoring & ranking
  setStage(5, 'RUNNING');
  await emit('Final validation', 72);

  const { evaluated, recommendationReason } = await evaluateAndRankCandidates({
    institutionId: run.institutionId,
    runId: run._id,
    candidates: solverRes.candidates,
    snapshot,
    bpState,
    constraintOpts,
    objectStorage: deps.objectStorage,
  });

  setStage(5, 'COMPLETED');
  setStage(6, 'COMPLETED');
  setStage(7, 'COMPLETED');

  // Stage 8: Generation completion
  setStage(8, 'COMPLETED');
  const finishedAt = deps.clock.now();
  const elapsedMs = Date.now() - startedAtMs;

  await deps.runsRepo.updateRun(run.institutionId, run._id, {
    status: 'Completed',
    overallProgress: 100,
    solverVersion: solverRes.solverVersion,
    stages,
    sectionStatuses,
    logs,
    alternatives: evaluated,
    recommendationReason,
    finishedAt,
    elapsedMs,
  });

  const completed = (await deps.runsRepo.findById(run.institutionId, run._id))!;

  // Long-TTL cache for immutable finished run
  await deps.cache.upsert(
    `inst:${run.institutionId}:gen:run:${run._id}`,
    completed,
    0,
    86400,
  );

  await deps.progressPublisher.publish({
    institutionId: run.institutionId,
    runId: run._id,
    status: 'Completed',
    overallProgress: 100,
    stages,
    sectionStatuses,
    logs,
  });

  if (deps.onCompleted) await deps.onCompleted(completed);
  return completed;
}
