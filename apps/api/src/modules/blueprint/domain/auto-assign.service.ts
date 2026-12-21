import type { BlueprintDocumentState } from '@slotly/ops';
import type { ValidationSnapshot } from '@slotly/validation';

export interface FacultyAutoAssignProposal {
  subjectId: string;
  subjectName: string;
  facultyId: string | null;
  facultyName: string | null;
  reason: string;
  status: 'proposed' | 'required';
}

export function proposeFacultyAssignments(
  snapshot: ValidationSnapshot,
  state: BlueprintDocumentState,
  totalSlotsPerWeek = 36,
): FacultyAutoAssignProposal[] {
  // Compute current assigned periods per faculty
  const currentLoad = new Map<string, number>();
  for (const sub of state.subjects) {
    if (sub.assignedFacultyId) {
      currentLoad.set(
        sub.assignedFacultyId,
        (currentLoad.get(sub.assignedFacultyId) ?? 0) + sub.periodsPerWeek,
      );
    }
  }

  const proposals: FacultyAutoAssignProposal[] = [];

  for (const sub of state.subjects) {
    if (sub.assignedFacultyId) continue;

    // Candidate must be: not archived, qualified for subject, have remaining workload, and available slots >= periodsPerWeek
    const candidates = snapshot.faculty
      .filter((f) => {
        if (f.archived) return false;
        if (!f.qualifiedSubjectIds.includes(sub.subjectId)) return false;
        const used = currentLoad.get(f.id) ?? 0;
        if (used + sub.periodsPerWeek > f.maxPeriods) return false;
        const availableSlots = Math.max(0, totalSlotsPerWeek - f.unavailableCount);
        if (availableSlots < sub.periodsPerWeek) return false;
        return true;
      })
      .sort((a, b) => {
        const remA = a.maxPeriods - (currentLoad.get(a.id) ?? 0);
        const remB = b.maxPeriods - (currentLoad.get(b.id) ?? 0);
        return remB - remA;
      });

    const pick = candidates[0];
    if (!pick) {
      proposals.push({
        subjectId: sub.subjectId,
        subjectName: sub.name,
        facultyId: null,
        facultyName: null,
        reason: 'No eligible faculty with remaining capacity is available.',
        status: 'required',
      });
      continue;
    }

    const usedBefore = currentLoad.get(pick.id) ?? 0;
    currentLoad.set(pick.id, usedBefore + sub.periodsPerWeek);

    proposals.push({
      subjectId: sub.subjectId,
      subjectName: sub.name,
      facultyId: pick.id,
      facultyName: pick.name,
      reason: `qualified, available, ${usedBefore} of ${pick.maxPeriods} periods used`,
      status: 'proposed',
    });
  }

  return proposals;
}
