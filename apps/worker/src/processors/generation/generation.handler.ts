import { GENERATION_STAGE_NAMES, SolverSolveResponseSchema, type OptimizationPriorities } from '@slotly/contracts';
import type { BlueprintDocumentState } from '@slotly/ops';
import type { SolverSolveRequest, SolverThreadPool } from '@slotly/solver';
import { evaluateBlueprint, evaluateCandidate, type ValidationSnapshot } from '@slotly/validation';
import type { Redis } from 'ioredis';
import type { Db } from 'mongodb';
import { PermanentJobError } from '../../common/errors.js';

export interface GenerationJobPayload {
  institutionId: string;
  projectId: string;
  runId: string;
  requestId?: string;
}

export async function handleGenerationJob(deps: {
  db: Db;
  pubRedis: Pick<Redis, 'publish' | 'get'>;
  solverPool: Pick<SolverThreadPool, 'solve' | 'cancel'>;
  redisUrl: string;
  payload: GenerationJobPayload;
}): Promise<{ status: 'Completed' | 'Failed' | 'Cancelled' | 'Skipped' }> {
  const { institutionId, projectId, runId } = deps.payload ?? {};
  if (!institutionId || !projectId || !runId) {
    throw new PermanentJobError(
      'INVALID_GENERATION_PAYLOAD',
      'Missing institutionId, projectId, or runId',
    );
  }
  const runsCol = deps.db.collection<{ _id: string } & Record<string, unknown>>('generation_runs');
  const run = await runsCol.findOne({ _id: runId, institutionId });
  if (!run) return { status: 'Skipped' };

  const project = await deps.db
    .collection<{ _id: string } & Record<string, unknown>>('projects')
    .findOne({ _id: projectId, institutionId });
  const snapshot = await deps.db
    .collection<{ _id: string } & Record<string, unknown>>('project_snapshots')
    .findOne({
      institutionId,
      projectId,
      snapshotVersion: run.resourceSnapshotVersion,
    });
  const bpNode = await deps.db
    .collection<{ _id: string } & Record<string, unknown>>('bp_nodes')
    .findOne({
      institutionId,
      blueprintId: project?.blueprintId,
    });
  if (!project || !snapshot || !bpNode) {
    throw new PermanentJobError(
      'MISSING_GENERATION_CONTEXT',
      'Missing project, snapshot, or blueprint for generation run',
    );
  }

  const bpState = bpNode.state as BlueprintDocumentState;
  const snapRes = snapshot.resources as ValidationSnapshot;
  const stages = GENERATION_STAGE_NAMES.map((name, idx) => ({
    index: idx + 1,
    name,
    status: idx === 0 ? 'COMPLETED' : 'NOT_STARTED',
  }));

  const publishProgress = async (status: string, overallProgress: number, logs: string[]) => {
    await runsCol.updateOne(
      { _id: runId, institutionId },
      { $set: { status, overallProgress, stages, logs, updatedAt: new Date() } },
    );
    await deps.pubRedis.publish(
      `slotly:gen_progress:${runId}`,
      JSON.stringify({ institutionId, runId, status, overallProgress, stages, logs }),
    );
  };

  if (await deps.pubRedis.get(`slotly:gen_cancel:${runId}`)) {
    await publishProgress('Cancelled', 0, ['Generation cancelled before start.']);
    return { status: 'Cancelled' };
  }

  const bpCheck = evaluateBlueprint(snapRes, bpState);
  if (!bpCheck.valid) {
    stages[0]!.status = 'FAILED';
    await publishProgress('Failed', 8, ['Blueprint validation failed.']);
    return { status: 'Failed' };
  }

  stages[1]!.status = 'COMPLETED';
  stages[2]!.status = 'RUNNING';
  await publishProgress('Running', 28, ['Blueprint and resources validated.']);

  if (await deps.pubRedis.get(`slotly:gen_cancel:${runId}`)) {
    await publishProgress('Cancelled', 28, ['Generation cancelled before solver execution.']);
    return { status: 'Cancelled' };
  }

  const workingDays = (snapshot.timetableDefaults as { workingDays?: string[] })?.workingDays ?? [
    'Mon',
    'Tue',
    'Wed',
    'Thu',
    'Fri',
  ];
  const periodsPerDay =
    (snapshot.timetableDefaults as { periodsPerDay?: number })?.periodsPerDay ?? 6;

  const defaultPriorities: OptimizationPriorities = {
    studentGaps: 'Medium',
    workloadBalance: 'Medium',
    labScheduling: 'Medium',
    roomUtilization: 'Medium',
    evenDistribution: 'Medium',
  };

  const solverRequest: SolverSolveRequest = {
    runId,
    institutionId,
    snapshotHash: String(run.snapshotHash),
    workingDays,
    periodsPerDay,
    alternatives: Number(run.alternativesRequested ?? 3),
    timeLimitSeconds: Number(run.timeLimitMinutes ?? 2) * 60,
    seed: Number(run.seed ?? 42),
    snapshot: snapRes,
    state: bpState,
    constraints: {
      workloadHardLimitEnabled: true,
      facultyMaxPeriodsPerDay: 6,
      facultyMaxConsecutive: 4,
      sectionMaxPeriodsPerDay: periodsPerDay,
      sectionMaxConsecutive: 4,
      labRequiredConsecutive: 2,
    },
    priorities: (run.priorities as OptimizationPriorities | undefined) ?? defaultPriorities,
  };

  const cancelPoll = setInterval(() => {
    void deps.pubRedis
      .get(`slotly:gen_cancel:${runId}`)
      .then((val) => {
        if (val) deps.solverPool.cancel(runId);
      })
      .catch(() => {});
  }, 500);

  let rawSolverRes;
  try {
    rawSolverRes = await deps.solverPool.solve(solverRequest, (ev) => {
      void deps.pubRedis
        .publish(`slotly:gen_progress:${runId}`, JSON.stringify(ev))
        .catch(() => {});
    });
  } finally {
    clearInterval(cancelPoll);
  }

  const solverRes = SolverSolveResponseSchema.parse(rawSolverRes);
  if (solverRes.snapshotHash !== run.snapshotHash) {
    throw new PermanentJobError('SNAPSHOT_HASH_MISMATCH', 'Solver snapshotHash mismatch');
  }

  if (solverRes.status === 'CANCELLED') {
    await runsCol.updateOne(
      { _id: runId, institutionId },
      { $set: { status: 'Cancelled', finishedAt: new Date(), updatedAt: new Date() } },
    );
    return { status: 'Cancelled' };
  }

  if (solverRes.status === 'INFEASIBLE' || solverRes.status === 'PARTIAL') {
    stages[2]!.status = 'COMPLETED';
    stages[3]!.status = 'FAILED';
    await runsCol.updateOne(
      { _id: runId, institutionId },
      {
        $set: {
          status: 'Failed',
          stages,
          failureDetail: solverRes.failure,
          partialResult: solverRes.status === 'PARTIAL',
          partialAllocatedSections: solverRes.partialAllocatedSections,
          partialFailedSections: solverRes.partialFailedSections,
          logs: solverRes.logs,
          finishedAt: new Date(),
          updatedAt: new Date(),
        },
      },
    );
    await deps.pubRedis.publish(
      `slotly:gen_progress:${runId}`,
      JSON.stringify({ institutionId, runId, status: 'Failed', overallProgress: 46, stages }),
    );
    return { status: 'Failed' };
  }

  for (let i = 2; i < stages.length; i++) {
    stages[i]!.status = 'COMPLETED';
  }

  const evaluated = solverRes.candidates.map((cand) => {
    const rep = evaluateCandidate(snapRes, bpState, cand.cells);
    return {
      id: `option-${cand.optionKey.toLowerCase()}`,
      optionKey: cand.optionKey,
      seed: cand.seed,
      valid: rep.valid,
      hardViolations: rep.hardViolationCount,
      warnings: rep.warningCount,
      overallScore: rep.metrics.overallScore,
      softPreferenceScore: rep.metrics.softPreferenceScore,
      softPreferenceTotal: rep.metrics.softPreferenceTotal,
      studentGaps: rep.metrics.studentGaps,
      highestFacultyLoad: rep.metrics.highestFacultyLoad,
      highestFacultyMax: rep.metrics.highestFacultyMax,
      workloadBalanceScore: rep.metrics.workloadBalanceScore,
      rank: null as number | null,
      recommended: false,
      cells: cand.cells,
      issues: rep.issues,
    };
  });

  const validAlts = evaluated.filter((a) => a.valid).sort((a, b) => b.overallScore - a.overallScore);
  validAlts.forEach((a, idx) => {
    a.rank = idx + 1;
    if (idx === 0) a.recommended = true;
  });

  await runsCol.updateOne(
    { _id: runId, institutionId },
    {
      $set: {
        status: 'Completed',
        overallProgress: 100,
        solverVersion: solverRes.solverVersion,
        stages,
        alternatives: evaluated,
        logs: solverRes.logs,
        finishedAt: new Date(),
        updatedAt: new Date(),
      },
    },
  );
  await deps.pubRedis.publish(
    `slotly:gen_progress:${runId}`,
    JSON.stringify({ institutionId, runId, status: 'Completed', overallProgress: 100, stages }),
  );
  return { status: 'Completed' };
}
