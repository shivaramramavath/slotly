import { SolverSolveResponseSchema, type SolverSolveResponse } from '@slotly/contracts';
import type { ISolver, SolverSolveInput } from '../../domain/ports/solver.port.js';

export class HttpSolverAdapter implements ISolver {
  constructor(private readonly baseUrl: string) {}

  async solve(input: SolverSolveInput): Promise<SolverSolveResponse> {
    const res = await fetch(`${this.baseUrl.replace(/\/$/, '')}/solve`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        runId: input.runId,
        snapshotHash: input.snapshotHash,
        workingDays: input.workingDays,
        periodsPerDay: input.periodsPerDay,
        alternatives: input.alternatives,
        timeLimitSeconds: input.timeLimitSeconds,
        seed: input.seed,
        redisUrl: input.redisUrl ?? null,
        faculty: input.snapshot.faculty.map((f) => ({
          id: f.id,
          facultyId: f.facultyId,
          name: f.name,
          department: f.department,
          qualifiedSubjectIds: f.qualifiedSubjectIds,
          maxPeriods: f.maxPeriods,
          unavailableSlots: f.unavailableSlots ?? [],
          archived: f.archived,
        })),
        subjects: input.snapshot.subjects.map((s) => ({
          id: s.id,
          code: s.code,
          name: s.name,
          requiredRoomType: s.requiredRoomType,
          requiredEquipment: s.requiredEquipment,
          archived: s.archived,
        })),
        rooms: input.snapshot.rooms.map((r) => ({
          id: r.id,
          name: r.name,
          type: r.type,
          capacity: r.capacity,
          equipment: r.equipment,
          unavailableSlots: r.unavailableSlots ?? [],
          archived: r.archived,
        })),
        sections: input.state.sections.map((sec) => ({
          sectionId: sec.sectionId,
          name: sec.name,
          strength: sec.strength,
          fixedRoomId: sec.fixedRoomId,
        })),
        blueprintSubjects: input.state.subjects.map((b) => ({
          subjectId: b.subjectId,
          code: b.code,
          name: b.name,
          sectionId: (b as unknown as { sectionId?: string }).sectionId ?? null,
          periodsPerWeek: b.periodsPerWeek,
          consecutivePeriods: b.consecutivePeriods,
          isRequired: b.isRequired,
          assignedFacultyId: b.assignedFacultyId,
        })),
        constraints: input.constraints,
        priorities: input.priorities,
      }),
    });

    if (!res.ok) {
      const text = await res.text().catch(() => '');
      throw new Error(`Solver HTTP ${res.status}: ${text}`);
    }
    const json = await res.json();
    return SolverSolveResponseSchema.parse(json);
  }
}
