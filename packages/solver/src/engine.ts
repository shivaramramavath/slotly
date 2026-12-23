import type {
  SolverCandidateOutput,
  SolverFailureDetail,
  SolverSolveResponse,
  TimetableCell,
} from '@slotly/contracts';
import {
  buildRequirements,
  createGridState,
  decomposeComponents,
  mulberry32,
} from './model-builder.js';
import { SolverRuleRegistry } from './rules.js';
import type {
  ISolverEngineStrategy,
  Placement,
  Requirement,
  SolveEngineHooks,
  SolverGridState,
  SolverSolveRequest,
} from './types.js';

export const IN_PROCESS_SOLVER_VERSION = 'slotly-ts-cp-1.0';
const OPTION_LETTERS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J'];

interface CandidateDomainSlot {
  dayIdx: number;
  startPeriod: number;
  roomIdx: number;
}

interface ComponentSolveResult {
  feasible: boolean;
  cancelled: boolean;
  cells: TimetableCell[];
  objectiveValue: number;
  solveTimeMs: number;
  coreIndices: number[];
  allocatedSectionIds: string[];
  failedSectionIds: string[];
}

function blockMask(startPeriod: number, blockLen: number): number {
  let mask = 0;
  for (let o = 0; o < blockLen; o++) {
    mask |= 1 << (startPeriod + o);
  }
  return mask;
}

function applyPlacement(
  state: SolverGridState,
  req: Requirement,
  localIdx: number,
  dayIdx: number,
  startPeriod: number,
  roomIdx: number,
): void {
  const secIdx = state.sectionIndexById.get(req.section.sectionId)!;
  const facIdx = state.facultyIndexById.get(req.faculty.id)!;
  const mask = blockMask(startPeriod, req.blockLen);

  state.secBusy[secIdx]![dayIdx]! |= mask;
  state.facBusy[facIdx]![dayIdx]! |= mask;
  state.roomBusy[roomIdx]![dayIdx]! |= mask;
  state.facDayCount[facIdx]![dayIdx]! += req.blockLen;
  state.secDayCount[secIdx]![dayIdx]! += req.blockLen;
  state.facTotalLoad[facIdx]! += req.blockLen;
  state.placements[localIdx] = { reqIdx: localIdx, dayIdx, startPeriod, roomIdx };
}

function unapplyPlacement(
  state: SolverGridState,
  req: Requirement,
  localIdx: number,
): Placement | null {
  const prev = state.placements[localIdx];
  if (!prev) return null;

  const secIdx = state.sectionIndexById.get(req.section.sectionId)!;
  const facIdx = state.facultyIndexById.get(req.faculty.id)!;
  const mask = blockMask(prev.startPeriod, req.blockLen);

  state.secBusy[secIdx]![prev.dayIdx]! &= ~mask;
  state.facBusy[facIdx]![prev.dayIdx]! &= ~mask;
  state.roomBusy[prev.roomIdx]![prev.dayIdx]! &= ~mask;
  state.facDayCount[facIdx]![prev.dayIdx]! -= req.blockLen;
  state.secDayCount[secIdx]![prev.dayIdx]! -= req.blockLen;
  state.facTotalLoad[facIdx]! -= req.blockLen;
  state.placements[localIdx] = null;
  return prev;
}

export class ConstraintPropagationEngine implements ISolverEngineStrategy {
  readonly version = IN_PROCESS_SOLVER_VERSION;

  constructor(
    private readonly rules: SolverRuleRegistry = SolverRuleRegistry.createDefault(),
  ) {}

  solve(request: SolverSolveRequest, hooks: SolveEngineHooks = {}): SolverSolveResponse {
    const logs: string[] = [];

    if (hooks.shouldCancel?.()) {
      return {
        status: 'CANCELLED',
        snapshotHash: request.snapshotHash,
        solverVersion: this.version,
        seed: request.seed,
        candidates: [],
        partialAllocatedSections: [],
        partialFailedSections: [],
        logs: ['Run cancelled before solve started.'],
      };
    }

    const { requirements, earlyFailure } = buildRequirements(request);
    if (earlyFailure) {
      return {
        status: 'INFEASIBLE',
        snapshotHash: request.snapshotHash,
        solverVersion: this.version,
        seed: request.seed,
        candidates: [],
        failure: earlyFailure,
        partialAllocatedSections: [],
        partialFailedSections: request.state.sections.map((s) => s.sectionId),
        logs: [earlyFailure.reason],
      };
    }

    const components = decomposeComponents(requirements);
    logs.push(
      `Decomposed ${request.state.sections.length} section(s) into ${components.length} component(s).`,
    );
    hooks.onProgress?.({
      runId: request.runId,
      stageIndex: 3,
      stageName: 'Candidate timetable generation',
      percent: 38,
      log: logs[logs.length - 1]!,
    });

    const candidates: SolverCandidateOutput[] = [];
    const totalDeadlineMs = Date.now() + Math.max(1, request.timeLimitSeconds) * 1000;

    for (let variantIdx = 0; variantIdx < request.alternatives; variantIdx++) {
      if (hooks.shouldCancel?.()) {
        return {
          status: 'CANCELLED',
          snapshotHash: request.snapshotHash,
          solverVersion: this.version,
          seed: request.seed,
          candidates,
          partialAllocatedSections: [],
          partialFailedSections: [],
          logs: [...logs, 'Run cancelled mid-generation.'],
        };
      }

      const variantSeed = request.seed + variantIdx * 97;
      const allCells: TimetableCell[] = [];
      let totalMs = 0;
      let totalObj = 0;
      let partial = false;
      const allocatedSecs = new Set<string>();
      const failedSecs = new Set<string>();

      const remainingBudgetMs = Math.max(500, totalDeadlineMs - Date.now());
      const perVariantBudgetMs = Math.max(
        400,
        Math.floor(remainingBudgetMs / Math.max(1, request.alternatives - variantIdx)),
      );

      for (let cIdx = 0; cIdx < components.length; cIdx++) {
        const comp = components[cIdx]!;
        const perCompBudgetMs = Math.max(
          250,
          Math.floor(perVariantBudgetMs / Math.max(1, components.length - cIdx)),
        );

        const res = this.solveComponent(
          comp,
          request,
          variantIdx,
          variantSeed + cIdx * 31,
          Date.now() + perCompBudgetMs,
          hooks,
        );

        if (res.cancelled) {
          return {
            status: 'CANCELLED',
            snapshotHash: request.snapshotHash,
            solverVersion: this.version,
            seed: request.seed,
            candidates,
            partialAllocatedSections: Array.from(allocatedSecs),
            partialFailedSections: Array.from(failedSecs),
            logs: [...logs, 'Run cancelled by user during component solve.'],
          };
        }

        totalMs += res.solveTimeMs;
        totalObj += res.objectiveValue;

        if (res.feasible) {
          allCells.push(...res.cells);
          for (const sId of res.allocatedSectionIds) allocatedSecs.add(sId);
        } else {
          partial = true;
          allCells.push(...res.cells); // best-effort partial cells
          for (const sId of res.failedSectionIds) failedSecs.add(sId);
        }
      }

      const pct = Math.min(82, 46 + Math.floor(((variantIdx + 1) / Math.max(1, request.alternatives)) * 36));
      hooks.onProgress?.({
        runId: request.runId,
        stageIndex: 4,
        stageName: 'Faculty, room and section allocation',
        percent: pct,
        log: `Generated candidate ${OPTION_LETTERS[variantIdx] ?? String(variantIdx + 1)}`,
      });

      if (allCells.length > 0 && !partial) {
        candidates.push({
          optionKey: OPTION_LETTERS[variantIdx] ?? `OPT_${variantIdx + 1}`,
          seed: variantSeed,
          cells: allCells,
          solveTimeMs: Math.round(totalMs * 100) / 100,
          objectiveValue: Math.round(totalObj * 100) / 100,
          partial: false,
        });
      } else if (partial && variantIdx === 0) {
        // Diagnose infeasibility on first failed component
        let failureDetail: SolverFailureDetail | undefined;
        for (const comp of components) {
          const diag = this.solveComponent(
            comp,
            request,
            0,
            request.seed,
            Date.now() + 1500,
            hooks,
          );
          if (!diag.feasible && !diag.cancelled) {
            const coreIndices = this.minimizeConflict(comp, request, hooks);
            failureDetail = this.diagnoseInfeasibility(comp, coreIndices);
            break;
          }
        }

        if (allCells.length > 0) {
          candidates.push({
            optionKey: OPTION_LETTERS[variantIdx] ?? 'A',
            seed: variantSeed,
            cells: allCells,
            solveTimeMs: Math.round(totalMs * 100) / 100,
            objectiveValue: Math.round(totalObj * 100) / 100,
            partial: true,
          });
        }

        return {
          status: allCells.length > 0 ? 'PARTIAL' : 'INFEASIBLE',
          snapshotHash: request.snapshotHash,
          solverVersion: this.version,
          seed: request.seed,
          candidates,
          failure: failureDetail,
          partialAllocatedSections: Array.from(allocatedSecs),
          partialFailedSections: Array.from(failedSecs),
          logs: [...logs, failureDetail?.reason ?? 'One or more components were infeasible.'],
        };
      }
    }

    if (candidates.length === 0) {
      return {
        status: 'INFEASIBLE',
        snapshotHash: request.snapshotHash,
        solverVersion: this.version,
        seed: request.seed,
        candidates: [],
        failure: this.diagnoseInfeasibility(requirements, []),
        partialAllocatedSections: [],
        partialFailedSections: request.state.sections.map((s) => s.sectionId),
        logs: [...logs, 'No feasible timetable candidate could be produced.'],
      };
    }

    return {
      status: 'COMPLETED',
      snapshotHash: request.snapshotHash,
      solverVersion: this.version,
      seed: request.seed,
      candidates,
      partialAllocatedSections: [],
      partialFailedSections: [],
      logs,
    };
  }

  solveComponent(
    compReqs: readonly Requirement[],
    req: SolverSolveRequest,
    variantIdx: number,
    seed: number,
    deadlineMs: number,
    hooks: SolveEngineHooks = {},
  ): ComponentSolveResult {
    const startMs = Date.now();
    const secIds = Array.from(new Set(compReqs.map((r) => r.section.sectionId)));

    if (compReqs.length === 0) {
      return {
        feasible: true,
        cancelled: false,
        cells: [],
        objectiveValue: 0,
        solveTimeMs: 0,
        coreIndices: [],
        allocatedSectionIds: secIds,
        failedSectionIds: [],
      };
    }

    const rng = mulberry32(seed);
    const state = createGridState(compReqs, req);

    // Precompute static domain slots per requirement
    const domains: CandidateDomainSlot[][] = compReqs.map((r) => {
      const slots: CandidateDomainSlot[] = [];
      for (let dIdx = 0; dIdx < state.daysCount; dIdx++) {
        const maxStart = state.periodsPerDay - r.blockLen + 1;
        for (let p = 1; p <= maxStart; p++) {
          for (const rm of r.compatibleRooms) {
            const rmIdx = state.roomIndexById.get(rm.id);
            if (rmIdx === undefined) continue;
            if (this.rules.isHardSatisfied(state, r, dIdx, p, rmIdx)) {
              slots.push({ dayIdx: dIdx, startPeriod: p, roomIdx: rmIdx });
            }
          }
        }
      }
      return slots;
    });

    // Quick check for empty static domains
    for (let i = 0; i < domains.length; i++) {
      if (domains[i]!.length === 0) {
        return {
          feasible: false,
          cancelled: false,
          cells: [],
          objectiveValue: 0,
          solveTimeMs: Date.now() - startMs,
          coreIndices: [i],
          allocatedSectionIds: [],
          failedSectionIds: secIds,
        };
      }
    }

    let bestPartialPlacements: Array<Placement | null> = new Array(compReqs.length).fill(null);
    let bestPartialCount = -1;
    let solved = false;
    let cancelled = false;
    let nodeCounter = 0;

    // Phase 1: Exact backtracking with MRV + randomized restarts
    const maxRestarts = 4;
    for (let restart = 0; restart < maxRestarts && !solved && !cancelled; restart++) {
      if (Date.now() > deadlineMs) break;
      // Reset state for restart
      for (let i = 0; i < compReqs.length; i++) {
        if (state.placements[i]) unapplyPlacement(state, compReqs[i]!, i);
      }

      const maxNodesForRestart = 15_000;
      let restartNodes = 0;

      const backtrack = (placedCount: number): boolean => {
        if (placedCount > bestPartialCount) {
          bestPartialCount = placedCount;
          bestPartialPlacements = state.placements.map((p) => (p ? { ...p } : null));
        }
        if (placedCount === compReqs.length) {
          return true;
        }
        nodeCounter++;
        restartNodes++;
        if ((nodeCounter & 255) === 0) {
          if (hooks.shouldCancel?.()) {
            cancelled = true;
            return false;
          }
          if (Date.now() > deadlineMs || restartNodes > maxNodesForRestart) {
            return false;
          }
        }

        // MRV: pick unplaced requirement with smallest valid candidate count
        let bestReqIdx = -1;
        let bestCandidates: Array<{ slot: CandidateDomainSlot; score: number }> = [];

        for (let i = 0; i < compReqs.length; i++) {
          if (state.placements[i] !== null) continue;
          const r = compReqs[i]!;
          const valid: Array<{ slot: CandidateDomainSlot; score: number }> = [];
          const dom = domains[i]!;
          for (let j = 0; j < dom.length; j++) {
            const slot = dom[j]!;
            if (this.rules.isHardSatisfied(state, r, slot.dayIdx, slot.startPeriod, slot.roomIdx)) {
              const score =
                this.rules.scoreSoft(
                  state,
                  r,
                  slot.dayIdx,
                  slot.startPeriod,
                  slot.roomIdx,
                  variantIdx,
                ) +
                rng() * (restart === 0 ? 0.25 : 2.5);
              valid.push({ slot, score });
            }
          }
          if (valid.length === 0) {
            return false; // Forward-check failure
          }
          if (bestReqIdx === -1 || valid.length < bestCandidates.length) {
            bestReqIdx = i;
            bestCandidates = valid;
            if (valid.length === 1) break;
          }
        }

        if (bestReqIdx === -1) return false;
        bestCandidates.sort((a, b) => a.score - b.score);

        const targetReq = compReqs[bestReqIdx]!;
        for (let k = 0; k < bestCandidates.length; k++) {
          const { slot } = bestCandidates[k]!;
          applyPlacement(
            state,
            targetReq,
            bestReqIdx,
            slot.dayIdx,
            slot.startPeriod,
            slot.roomIdx,
          );
          if (backtrack(placedCount + 1)) return true;
          unapplyPlacement(state, targetReq, bestReqIdx);
          if (cancelled || Date.now() > deadlineMs || restartNodes > maxNodesForRestart) {
            return false;
          }
        }

        return false;
      };

      solved = backtrack(0);
    }

    if (cancelled) {
      return {
        feasible: false,
        cancelled: true,
        cells: [],
        objectiveValue: 0,
        solveTimeMs: Date.now() - startMs,
        coreIndices: [],
        allocatedSectionIds: [],
        failedSectionIds: secIds,
      };
    }

    if (!solved) {
      // Restore best partial placements
      for (let i = 0; i < compReqs.length; i++) {
        if (state.placements[i]) unapplyPlacement(state, compReqs[i]!, i);
      }
      for (let i = 0; i < compReqs.length; i++) {
        const p = bestPartialPlacements[i];
        if (p) {
          applyPlacement(state, compReqs[i]!, i, p.dayIdx, p.startPeriod, p.roomIdx);
        }
      }
      return {
        feasible: false,
        cancelled: false,
        cells: this.extractCells(compReqs, state, req.workingDays),
        objectiveValue: 0,
        solveTimeMs: Date.now() - startMs,
        coreIndices: [],
        allocatedSectionIds: [],
        failedSectionIds: secIds,
      };
    }

    // Phase 2: Local search / simulated annealing to improve soft objective
    const optDeadlineMs = Math.min(deadlineMs, Date.now() + 350);
    let currentObj = this.computeTotalObjective(compReqs, state, variantIdx);
    const maxImproveIters = Math.min(400, compReqs.length * 12);

    for (let iter = 0; iter < maxImproveIters; iter++) {
      if ((iter & 31) === 0 && (Date.now() > optDeadlineMs || hooks.shouldCancel?.())) {
        break;
      }
      const rIdx = Math.floor(rng() * compReqs.length);
      const targetReq = compReqs[rIdx]!;
      const oldP = unapplyPlacement(state, targetReq, rIdx);
      if (!oldP) continue;

      const dom = domains[rIdx]!;
      const oldScore = this.rules.scoreSoft(
        state,
        targetReq,
        oldP.dayIdx,
        oldP.startPeriod,
        oldP.roomIdx,
        variantIdx,
      );

      let bestSlot: CandidateDomainSlot | null = null;
      let bestSlotScore = oldScore;
      const sampleCount = Math.min(12, dom.length);
      for (let s = 0; s < sampleCount; s++) {
        const cand = dom[Math.floor(rng() * dom.length)]!;
        if (!this.rules.isHardSatisfied(state, targetReq, cand.dayIdx, cand.startPeriod, cand.roomIdx)) {
          continue;
        }
        const candScore = this.rules.scoreSoft(
          state,
          targetReq,
          cand.dayIdx,
          cand.startPeriod,
          cand.roomIdx,
          variantIdx,
        );
        if (candScore < bestSlotScore) {
          bestSlotScore = candScore;
          bestSlot = cand;
        }
      }

      if (bestSlot) {
        applyPlacement(
          state,
          targetReq,
          rIdx,
          bestSlot.dayIdx,
          bestSlot.startPeriod,
          bestSlot.roomIdx,
        );
        currentObj = currentObj - oldScore + bestSlotScore;
      } else {
        applyPlacement(
          state,
          targetReq,
          rIdx,
          oldP.dayIdx,
          oldP.startPeriod,
          oldP.roomIdx,
        );
      }
    }

    return {
      feasible: true,
      cancelled: false,
      cells: this.extractCells(compReqs, state, req.workingDays),
      objectiveValue: currentObj,
      solveTimeMs: Date.now() - startMs,
      coreIndices: [],
      allocatedSectionIds: secIds,
      failedSectionIds: [],
    };
  }

  /**
   * Deletion-based conflict minimization: removes requirements one by one while the subset
   * remains infeasible to identify a minimal conflicting core.
   */
  minimizeConflict(
    compReqs: readonly Requirement[],
    req: SolverSolveRequest,
    hooks: SolveEngineHooks = {},
  ): number[] {
    if (compReqs.length <= 2) return compReqs.map((_, idx) => idx);
    let activeIndices = compReqs.map((_, idx) => idx);
    const minDeadline = Date.now() + 1500;

    for (let i = compReqs.length - 1; i >= 0; i--) {
      if (activeIndices.length <= 2) break;
      if (Date.now() > minDeadline || hooks.shouldCancel?.()) break;

      const candidateIndices = activeIndices.filter((idx) => idx !== i);
      const subset = candidateIndices.map((idx) => compReqs[idx]!);
      const res = this.solveComponent(
        subset,
        req,
        0,
        req.seed,
        Math.min(minDeadline, Date.now() + 120),
        hooks,
      );
      if (!res.feasible && !res.cancelled) {
        activeIndices = candidateIndices;
      }
    }

    return activeIndices;
  }

  private computeTotalObjective(
    compReqs: readonly Requirement[],
    state: SolverGridState,
    variantIdx: number,
  ): number {
    let total = 0;
    for (let i = 0; i < compReqs.length; i++) {
      const p = state.placements[i];
      if (!p) continue;
      total += this.rules.scoreSoft(
        state,
        compReqs[i]!,
        p.dayIdx,
        p.startPeriod,
        p.roomIdx,
        variantIdx,
      );
    }
    return total;
  }

  private extractCells(
    compReqs: readonly Requirement[],
    state: SolverGridState,
    workingDays: readonly string[],
  ): TimetableCell[] {
    const cells: TimetableCell[] = [];
    for (let i = 0; i < compReqs.length; i++) {
      const p = state.placements[i];
      if (!p) continue;
      const r = compReqs[i]!;
      const day = workingDays[p.dayIdx]!;
      const room = state.rooms[p.roomIdx]!;
      for (let o = 0; o < r.blockLen; o++) {
        cells.push({
          sectionId: r.section.sectionId,
          day,
          period: p.startPeriod + o,
          subjectId: r.subject.id,
          facultyId: r.faculty.id,
          roomId: room.id,
          locked: false,
        });
      }
    }
    return cells;
  }

  private diagnoseInfeasibility(
    compReqs: readonly Requirement[],
    coreIndices: readonly number[],
  ): SolverFailureDetail {
    const coreReqs =
      coreIndices.length > 0 ? coreIndices.map((i) => compReqs[i]!).filter(Boolean) : [...compReqs];

    const sections = Array.from(new Set(coreReqs.map((r) => r.section.name))).sort();
    const subjects = Array.from(new Set(coreReqs.map((r) => r.subject.name))).sort();
    const faculties = Array.from(new Set(coreReqs.map((r) => r.faculty.name))).sort();
    const sharedRooms = Array.from(
      new Set(coreReqs.flatMap((r) => r.compatibleRooms.map((rm) => rm.name))),
    ).sort();

    const roomStr =
      sharedRooms.length === 1 ? sharedRooms[0]! : sharedRooms.slice(0, 2).join(', ');
    const isLabClash = coreReqs.some((r) => r.subject.requiredRoomType === 'LAB');

    if (isLabClash && roomStr) {
      return {
        category: 'ROOM_ALLOCATION_FAILURE',
        title: 'Room allocation could not finish',
        reason: `${roomStr} was the only compatible lab for ${sections.join(' and ')}; no candidate could share it without a clash.`,
        sections,
        subject: subjects[0],
        faculty: faculties[0],
        room: roomStr,
        period: 'All remaining lab periods',
        suggestions: [
          {
            label: 'Add another compatible lab',
            actionLabel: 'Open Resource Library',
            hrefSuffix: '/resources',
          },
          {
            label: `Split ${subjects[0] ?? 'subject'} into shorter sessions`,
            actionLabel: 'Open Blueprint',
            hrefSuffix: '/blueprint?step=2',
          },
          {
            label: 'Check Blueprint validation again',
            actionLabel: 'Review Validation',
            hrefSuffix: '/validate',
          },
        ],
      };
    }

    return {
      category: 'SCHEDULING_INFEASIBLE',
      title: 'Scheduling could not finish',
      reason: `Could not schedule ${subjects.join(', ')} for ${sections.join(', ')} within the available periods and resource limits.`,
      sections,
      subject: subjects[0],
      faculty: faculties[0],
      room: roomStr || undefined,
      period: 'All available periods',
      suggestions: [
        {
          label: 'Add another compatible room',
          actionLabel: 'Open Resource Library',
          hrefSuffix: '/resources',
        },
        {
          label: `Split ${subjects[0] ?? 'subject'} into shorter sessions`,
          actionLabel: 'Open Blueprint',
          hrefSuffix: '/blueprint?step=2',
        },
        {
          label: 'Check Blueprint validation again',
          actionLabel: 'Review Validation',
          hrefSuffix: '/validate',
        },
      ],
    };
  }
}
