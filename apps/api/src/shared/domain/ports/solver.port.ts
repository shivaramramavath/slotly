import type { SolverSolveResponse, OptimizationPriorities } from '@slotly/contracts';
import type { BlueprintDocumentState } from '@slotly/ops';
import type { ValidationSnapshot } from '@slotly/validation';

export interface SolverSolveInput {
  runId: string;
  snapshotHash: string;
  workingDays: string[];
  periodsPerDay: number;
  alternatives: number;
  timeLimitSeconds: number;
  seed: number;
  redisUrl?: string;
  snapshot: ValidationSnapshot;
  state: BlueprintDocumentState;
  constraints: {
    workloadHardLimitEnabled: boolean;
    facultyMaxPeriodsPerDay: number;
    facultyMaxConsecutive: number;
    sectionMaxPeriodsPerDay: number;
    sectionMaxConsecutive: number;
    labRequiredConsecutive: number;
  };
  priorities: OptimizationPriorities;
}

export interface ISolver {
  solve(input: SolverSolveInput): Promise<SolverSolveResponse>;
}
