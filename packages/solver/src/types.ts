import type {
  OptimizationPriorities,
  SolverFailureDetail,
  SolverSolveResponse,
  TimetableCell,
} from '@slotly/contracts';
import type { BlueprintDocumentState, BlueprintSection, BlueprintSubjectEntry } from '@slotly/ops';
import type {
  SnapshotFaculty,
  SnapshotRoom,
  SnapshotSubject,
  ValidationSnapshot,
} from '@slotly/validation';

export interface SolverConstraintsInput {
  workloadHardLimitEnabled: boolean;
  facultyMaxPeriodsPerDay: number;
  facultyMaxConsecutive: number;
  sectionMaxPeriodsPerDay: number;
  sectionMaxConsecutive: number;
  labRequiredConsecutive: number;
}

export interface SolverSolveRequest {
  runId: string;
  institutionId?: string;
  snapshotHash: string;
  workingDays: string[];
  periodsPerDay: number;
  alternatives: number;
  timeLimitSeconds: number;
  seed: number;
  snapshot: ValidationSnapshot;
  state: BlueprintDocumentState;
  constraints: SolverConstraintsInput;
  priorities: OptimizationPriorities;
}

export interface SolverProgressEvent {
  runId: string;
  stageIndex: number;
  stageName: string;
  percent: number;
  log: string;
}

export interface Requirement {
  idx: number;
  section: BlueprintSection;
  bpSub: BlueprintSubjectEntry;
  subject: SnapshotSubject;
  faculty: SnapshotFaculty;
  blockLen: number;
  blockIdx: number;
  compatibleRooms: SnapshotRoom[];
}

export interface Placement {
  reqIdx: number;
  dayIdx: number;
  startPeriod: number; // 1-based
  roomIdx: number;
}

export interface SolverGridState {
  daysCount: number;
  periodsPerDay: number;
  sectionIndexById: Map<string, number>;
  facultyIndexById: Map<string, number>;
  roomIndexById: Map<string, number>;
  rooms: SnapshotRoom[];
  faculties: SnapshotFaculty[];
  sections: BlueprintSection[];
  secBusy: number[][]; // [secIdx][dayIdx] bitmask (bit p = period p)
  facBusy: number[][]; // [facIdx][dayIdx] bitmask
  roomBusy: number[][]; // [roomIdx][dayIdx] bitmask
  facUnavail: number[][]; // [facIdx][dayIdx] bitmask
  roomUnavail: number[][]; // [roomIdx][dayIdx] bitmask
  facDayCount: number[][]; // [facIdx][dayIdx]
  secDayCount: number[][]; // [secIdx][dayIdx]
  facTotalLoad: number[]; // [facIdx]
  placements: Array<Placement | null>; // indexed by reqIdx (local to component)
  constraints: SolverConstraintsInput;
  priorities: OptimizationPriorities;
}

export interface ISolverHardRule {
  readonly id: string;
  readonly description: string;
  isSatisfied(
    state: SolverGridState,
    req: Requirement,
    dayIdx: number,
    startPeriod: number,
    roomIdx: number,
  ): boolean;
}

export interface ISolverSoftRule {
  readonly id: string;
  readonly description: string;
  scorePlacement(
    state: SolverGridState,
    req: Requirement,
    dayIdx: number,
    startPeriod: number,
    roomIdx: number,
    variantIdx: number,
  ): number;
}

export interface SolveEngineHooks {
  onProgress?: (event: SolverProgressEvent) => void;
  shouldCancel?: () => boolean;
}

export interface ISolverEngineStrategy {
  readonly version: string;
  solve(request: SolverSolveRequest, hooks?: SolveEngineHooks): SolverSolveResponse;
}

export interface SolverPoolOptions {
  poolSize: number;
  maxQueueSize: number;
  maxPerInstitution: number;
  workerMaxMemoryMb: number;
  workerEntryPath?: string;
}

export interface SolverPoolStats {
  poolSize: number;
  activeWorkers: number;
  busyWorkers: number;
  queuedJobs: number;
  completedJobs: number;
  failedJobs: number;
  cancelledJobs: number;
  eventLoopLagMs: {
    p50: number;
    p95: number;
    p99: number;
    max: number;
  };
}

export interface WorkerInboundMessage {
  type: 'solve' | 'cancel';
  jobId: string;
  request?: SolverSolveRequest;
  runId?: string;
}

export interface WorkerOutboundMessage {
  type: 'progress' | 'result' | 'error';
  jobId: string;
  event?: SolverProgressEvent;
  response?: SolverSolveResponse;
  error?: string;
}

export type { TimetableCell, SolverFailureDetail, SolverSolveResponse };
