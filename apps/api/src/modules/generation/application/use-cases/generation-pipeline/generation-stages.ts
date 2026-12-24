import { GENERATION_STAGE_NAMES, type SolverCandidateOutput } from '@slotly/contracts';
import type { BlueprintDocumentState } from '@slotly/ops';
import { evaluateCandidate, type CandidateConstraintOptions } from '@slotly/validation';
import type { IObjectStorage } from '../../../../../shared/application/interfaces/object-storage.port.js';
import type { ProjectSnapshotEntity } from '../../../../projects/index.js';
import type { GenerationAlternative, GenerationStageState } from '../../../domain/entities.js';

export interface GenerationStageResult {
  continuePipeline: boolean;
}

export interface GenerationStage<TContext = unknown> {
  readonly index: number;
  readonly name: string;
  execute(ctx: TContext): Promise<GenerationStageResult>;
}

export function buildInitialStages(): GenerationStageState[] {
  return GENERATION_STAGE_NAMES.map((name, idx) => ({
    index: idx + 1,
    name,
    status: 'NOT_STARTED',
  }));
}

export async function evaluateAndRankCandidates(params: {
  institutionId: string;
  runId: string;
  candidates: SolverCandidateOutput[];
  snapshot: ProjectSnapshotEntity;
  bpState: BlueprintDocumentState;
  constraintOpts: CandidateConstraintOptions;
  objectStorage: IObjectStorage;
}): Promise<{ evaluated: GenerationAlternative[]; recommendationReason: string }> {
  const evaluated: GenerationAlternative[] = [];
  for (const cand of params.candidates) {
    const report = evaluateCandidate(
      params.snapshot.resources,
      params.bpState,
      cand.cells,
      params.constraintOpts,
    );
    const cellsJson = JSON.stringify(cand.cells);
    let cells = cand.cells;
    let cellsObjectKey: string | undefined;

    if (Buffer.byteLength(cellsJson, 'utf8') > 1_048_576) {
      cellsObjectKey = `inst/${params.institutionId}/gen/${params.runId}/option-${cand.optionKey.toLowerCase()}.json`;
      await params.objectStorage.putObject(cellsObjectKey, cellsJson, 'application/json');
      cells = [];
    }

    evaluated.push({
      id: `option-${cand.optionKey.toLowerCase()}`,
      optionKey: cand.optionKey,
      seed: cand.seed,
      valid: report.valid,
      hardViolations: report.hardViolationCount,
      warnings: report.warningCount,
      overallScore: report.metrics.overallScore,
      softPreferenceScore: report.metrics.softPreferenceScore,
      softPreferenceTotal: report.metrics.softPreferenceTotal,
      studentGaps: report.metrics.studentGaps,
      highestFacultyLoad: report.metrics.highestFacultyLoad,
      highestFacultyMax: report.metrics.highestFacultyMax,
      workloadBalanceScore: report.metrics.workloadBalanceScore,
      rank: null,
      recommended: false,
      cells,
      cellsObjectKey,
      issues: report.issues,
    });
  }

  const validAlts = evaluated
    .filter((a) => a.valid)
    .sort((a, b) => b.overallScore - a.overallScore || a.studentGaps - b.studentGaps);

  validAlts.forEach((alt, idx) => {
    alt.rank = idx + 1;
    if (idx === 0) alt.recommended = true;
  });

  let recommendationReason = 'No valid alternatives met all hard constraints.';
  if (validAlts.length > 0) {
    const top = validAlts[0]!;
    const second = validAlts[1];
    const invalidAlts = evaluated.filter((a) => !a.valid);
    const parts = [
      `Why Option ${top.optionKey}: chosen from the ${validAlts.length} valid option${validAlts.length > 1 ? 's' : ''}.`,
    ];
    if (second) {
      parts.push(
        `It has the highest overall score (${top.overallScore} vs ${second.overallScore}), meets ${top.softPreferenceScore} of ${top.softPreferenceTotal} soft preferences (vs ${second.softPreferenceScore} of ${second.softPreferenceTotal}) and leaves ${top.studentGaps} student gaps (vs ${second.studentGaps}).`,
      );
    } else {
      parts.push(
        `Overall score ${top.overallScore}, ${top.softPreferenceScore} of ${top.softPreferenceTotal} soft preferences met, ${top.studentGaps} student gaps.`,
      );
    }
    if (invalidAlts.length > 0) {
      parts.push(
        `Option ${invalidAlts.map((a) => a.optionKey).join(', ')} breaks a hard rule, so it is not ranked and cannot be chosen.`,
      );
    }
    parts.push('Opening an option in the Editor creates a draft. Nothing is published.');
    recommendationReason = parts.join(' ');
  }

  return { evaluated, recommendationReason };
}
