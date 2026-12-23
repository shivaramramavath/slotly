import type { SolverCandidateOutput, SolverSolveResponse, TimetableCell } from '@slotly/contracts';
import type { ISolver, SolverSolveInput } from '../../src/shared/application/interfaces/solver.port.js';

export class FakeSolverAdapter implements ISolver {
  public scriptedResponses = new Map<string, SolverSolveResponse>();
  public forceTamperedOptionC = false;

  async solve(input: SolverSolveInput): Promise<SolverSolveResponse> {
    const scripted = this.scriptedResponses.get(input.snapshotHash);
    if (scripted) {
      return { ...scripted, snapshotHash: input.snapshotHash };
    }

    const days = input.workingDays.length > 0 ? input.workingDays : ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'];
    const periodsPerDay = Math.max(1, input.periodsPerDay);
    const optionKeys = ['A', 'B', 'C', 'D', 'E'];
    const candidates: SolverCandidateOutput[] = [];

    for (let optIdx = 0; optIdx < input.alternatives; optIdx++) {
      const cells: TimetableCell[] = [];
      const facBusy = new Set<string>();
      const roomBusy = new Set<string>();
      const secBusy = new Set<string>();

      for (const sec of input.state.sections) {
        let dayCursor = optIdx % days.length;
        let periodCursor = 1;

        for (const sub of input.state.subjects) {
          if (!sub.isRequired || !sub.assignedFacultyId) continue;
          const snapSub = input.snapshot.subjects.find((s) => s.id === sub.subjectId);
          const isLab = snapSub?.requiredRoomType === 'LAB';
          const compatibleRoom =
            (!isLab && sec.fixedRoomId ? input.snapshot.rooms.find((r) => r.id === sec.fixedRoomId) : undefined) ??
            input.snapshot.rooms.find(
              (r) =>
                !r.archived &&
                r.capacity >= sec.strength &&
                (!snapSub ||
                  snapSub.requiredRoomType === 'ANY' ||
                  r.type === snapSub.requiredRoomType ||
                  ((snapSub.requiredRoomType === 'CLASSROOM' || snapSub.requiredRoomType === 'LECTURE') &&
                    (r.type === 'CLASSROOM' || r.type === 'LECTURE'))),
            ) ??
            input.snapshot.rooms[0];

          if (!compatibleRoom) continue;

          for (let pIdx = 0; pIdx < sub.periodsPerWeek; pIdx++) {
            let placed = false;
            for (let attempt = 0; attempt < days.length * periodsPerDay; attempt++) {
              const d = days[dayCursor % days.length]!;
              const p = ((periodCursor - 1) % periodsPerDay) + 1;
              const fk = `${sub.assignedFacultyId}::${d}::${p}`;
              const rk = `${compatibleRoom.id}::${d}::${p}`;
              const sk = `${sec.sectionId}::${d}::${p}`;

              if (!facBusy.has(fk) && !roomBusy.has(rk) && !secBusy.has(sk)) {
                facBusy.add(fk);
                roomBusy.add(rk);
                secBusy.add(sk);
                cells.push({
                  sectionId: sec.sectionId,
                  day: d,
                  period: p,
                  subjectId: sub.subjectId,
                  facultyId: sub.assignedFacultyId,
                  roomId: compatibleRoom.id,
                  locked: false,
                });
                placed = true;
                periodCursor++;
                if (periodCursor > periodsPerDay) {
                  periodCursor = 1;
                  dayCursor++;
                }
                break;
              }
              periodCursor++;
              if (periodCursor > periodsPerDay) {
                periodCursor = 1;
                dayCursor++;
              }
            }
            if (!placed) {
              return {
                status: 'INFEASIBLE',
                snapshotHash: input.snapshotHash,
                solverVersion: 'fake-solver-1.0',
                seed: input.seed,
                candidates: [],
                failure: {
                  category: 'ROOM_ALLOCATION_FAILURE',
                  title: 'Room allocation could not finish',
                  reason: `${compatibleRoom.name} could not accommodate ${sec.name} without a clash.`,
                  sections: [sec.name],
                  subject: sub.name,
                  room: compatibleRoom.name,
                  period: 'All remaining periods',
                  suggestions: [
                    { label: 'Add another compatible room', actionLabel: 'Open Resource Library', hrefSuffix: '/resources' },
                    { label: 'Split subject sessions', actionLabel: 'Open Blueprint', hrefSuffix: '/blueprint?step=2' },
                    { label: 'Check Blueprint validation', actionLabel: 'Review Validation', hrefSuffix: '/validate' },
                  ],
                },
                partialAllocatedSections: [],
                partialFailedSections: [sec.sectionId],
                logs: ['FakeSolver reported infeasibility'],
              };
            }
          }
        }
      }

      // Optional tampered Option C (faculty double booking) for testing stage-5 independent validator
      if (this.forceTamperedOptionC && optIdx === 2 && cells.length >= 2) {
        const first = cells[0]!;
        const second = cells.find((c) => c.sectionId !== first.sectionId) ?? cells[1]!;
        second.day = first.day;
        second.period = first.period;
        second.facultyId = first.facultyId;
      }

      candidates.push({
        optionKey: optionKeys[optIdx]!,
        seed: input.seed + optIdx * 97,
        cells,
        solveTimeMs: 12 + optIdx * 3,
        objectiveValue: 100 - optIdx * 5,
        partial: false,
      });
    }

    return {
      status: 'COMPLETED',
      snapshotHash: input.snapshotHash,
      solverVersion: 'fake-solver-1.0',
      seed: input.seed,
      candidates,
      partialAllocatedSections: [],
      partialFailedSections: [],
      logs: [`FakeSolver generated ${candidates.length} candidate(s).`],
    };
  }
}
