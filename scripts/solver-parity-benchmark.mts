import { performance } from 'node:perf_hooks';
import { pathToFileURL } from 'node:url';
import type { BlueprintDocumentState } from '../packages/ops/dist/index.js';
import { SolverThreadPool, type SolverSolveRequest } from '../packages/solver/dist/index.js';
import { evaluateCandidate, type ValidationSnapshot } from '../packages/validation/dist/index.js';

function buildScenario(
  name: string,
  sectionCount: number,
  facultyCount: number,
  roomCount: number,
  infeasibleLab = false,
): SolverSolveRequest {
  const faculty = Array.from({ length: facultyCount }, (_, i) => ({
    id: `fac-${i}`,
    facultyId: `FAC-${i}`,
    name: `Prof. Faculty ${i}`,
    department: 'CSE',
    qualifiedSubjectIds: ['sub-0', 'sub-1', 'sub-2', 'sub-3', 'sub-4', 'sub-5'],
    maxPeriods: 24,
    unavailableCount: 0,
    unavailableSlots: i % 5 === 0 ? [{ day: 'Mon', period: 1 }] : [],
    archived: false,
  }));

  const subjects = [
    { id: 'sub-0', code: 'CS101', name: 'Algorithms', requiredRoomType: 'CLASSROOM', requiredEquipment: [], archived: false },
    { id: 'sub-1', code: 'CS102', name: 'Systems', requiredRoomType: 'CLASSROOM', requiredEquipment: [], archived: false },
    { id: 'sub-2', code: 'CS103', name: 'Databases', requiredRoomType: 'CLASSROOM', requiredEquipment: [], archived: false },
    { id: 'sub-3', code: 'CS104', name: 'Networks', requiredRoomType: 'CLASSROOM', requiredEquipment: [], archived: false },
    { id: 'sub-4', code: 'CS105', name: 'AI', requiredRoomType: 'CLASSROOM', requiredEquipment: [], archived: false },
    { id: 'sub-5', code: 'CS106L', name: 'Systems Lab', requiredRoomType: 'LAB', requiredEquipment: ['PC'], archived: false },
  ];

  const rooms = Array.from({ length: roomCount }, (_, i) => {
    const isLab = infeasibleLab ? i === 0 : i % 4 === 3;
    return {
      id: `rm-${i}`,
      name: isLab ? `Lab ${i}` : `Room ${i}`,
      type: isLab ? 'LAB' : 'CLASSROOM',
      capacity: 70,
      equipment: isLab ? ['PC'] : [],
      archived: false,
    };
  });

  const sections = Array.from({ length: sectionCount }, (_, i) => ({
    sectionId: `sec-${i}`,
    name: `SEC-${i}`,
    strength: 60,
    fixedRoomId: null,
    batches: [],
  }));

  // Infeasible lab: 20 sections each needing 2 periods/week in 1 lab = 40 > 30 slots
  const bpSubjects = [
    {
      subjectId: 'sub-0',
      code: 'CS101',
      name: 'Algorithms',
      periodsPerWeek: 3,
      consecutivePeriods: 1,
      requiredRoomType: 'CLASSROOM',
      requiredEquipment: [],
      isRequired: true,
      assignedFacultyId: faculty[0]!.id,
      electiveGroup: null,
    },
    {
      subjectId: 'sub-1',
      code: 'CS102',
      name: 'Systems',
      periodsPerWeek: 3,
      consecutivePeriods: 1,
      requiredRoomType: 'CLASSROOM',
      requiredEquipment: [],
      isRequired: true,
      assignedFacultyId: faculty[1]!.id,
      electiveGroup: null,
    },
    {
      subjectId: 'sub-5',
      code: 'CS106L',
      name: 'Systems Lab',
      periodsPerWeek: infeasibleLab ? 4 : 2,
      consecutivePeriods: 2,
      requiredRoomType: 'LAB',
      requiredEquipment: ['PC'],
      isRequired: true,
      assignedFacultyId: faculty[Math.min(2, faculty.length - 1)]!.id,
      electiveGroup: null,
    },
  ];

  // Note: For multi-section scalability without single-faculty bottleneck, assign distinct faculty per group
  const state: BlueprintDocumentState = {
    rev: 1,
    scope: {
      departmentIds: ['dept-cse'],
      programIds: [],
      yearOfStudy: '2',
      semester: '3',
      academicYear: '2026-27',
      term: 'Autumn',
    },
    hierarchyNodes: [],
    curriculumSource: 'new',
    sections: sections.slice(0, Math.min(sectionCount, Math.max(1, Math.floor(facultyCount / 3)))),
    subjects: bpSubjects,
    missingRequiredSubjects: [],
    overrides: {},
    advanced: {},
    layoutPositions: {},
  };

  if (infeasibleLab) {
    // Force all sections to share 1 lab and 1 faculty to exceed 30 slots
    state.sections = sections;
  }

  const snapshot: ValidationSnapshot = { faculty, subjects, rooms };

  return {
    runId: `bench-${name}`,
    institutionId: 'inst-bench',
    snapshotHash: `hash-${name}`,
    workingDays: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'],
    periodsPerDay: 6,
    alternatives: 3,
    timeLimitSeconds: 15,
    seed: 42,
    snapshot,
    state,
    constraints: {
      workloadHardLimitEnabled: false,
      facultyMaxPeriodsPerDay: 6,
      facultyMaxConsecutive: 4,
      sectionMaxPeriodsPerDay: 6,
      sectionMaxConsecutive: 4,
      labRequiredConsecutive: 2,
    },
    priorities: {
      studentGaps: 'High',
      workloadBalance: 'Medium',
      labScheduling: 'High',
      roomUtilization: 'Low',
      evenDistribution: 'Medium',
    },
  };
}

async function runPythonSolver(req: SolverSolveRequest) {
  const start = performance.now();
  const res = await fetch('http://127.0.0.1:8000/solve', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      runId: req.runId,
      snapshotHash: req.snapshotHash,
      workingDays: req.workingDays,
      periodsPerDay: req.periodsPerDay,
      alternatives: req.alternatives,
      timeLimitSeconds: req.timeLimitSeconds,
      seed: req.seed,
      faculty: req.snapshot.faculty,
      subjects: req.snapshot.subjects,
      rooms: req.snapshot.rooms,
      sections: req.state.sections,
      blueprintSubjects: req.state.subjects,
      constraints: req.constraints,
      priorities: req.priorities,
    }),
  });
  const elapsedMs = performance.now() - start;
  const json = (await res.json()) as {
    status: string;
    candidates?: Array<{ cells: unknown[]; objectiveValue: number }>;
  };
  return { elapsedMs, json };
}

async function main() {
  const pool = new SolverThreadPool({
    poolSize: 2,
    maxQueueSize: 16,
    maxPerInstitution: 4,
    workerMaxMemoryMb: 512,
  });

  const scenarios = [
    { label: 'Small (3 sec)', req: buildScenario('small', 3, 9, 8), runPy: true },
    { label: 'Medium (6 sec)', req: buildScenario('medium', 6, 18, 16), runPy: true },
    { label: 'Large (150 sec)', req: buildScenario('large', 150, 180, 160), runPy: false },
    { label: 'Infeasible Lab', req: buildScenario('infeasible', 16, 10, 8, true), runPy: true },
  ];

  const rows: Array<Record<string, unknown>> = [];

  for (const sc of scenarios) {
    const t0 = performance.now();
    const tsRes = await pool.solve(sc.req);
    const tsMs = Math.round(performance.now() - t0);

    let tsValidCount = 0;
    let firstIssues: unknown[] = [];
    for (const c of tsRes.candidates) {
      const report = evaluateCandidate(sc.req.snapshot, sc.req.state, c.cells, {
        workloadHardLimitEnabled: sc.req.constraints.workloadHardLimitEnabled,
        facultyMaxPeriodsPerDay: sc.req.constraints.facultyMaxPeriodsPerDay,
        facultyMaxConsecutive: sc.req.constraints.facultyMaxConsecutive,
        sectionMaxPeriodsPerDay: sc.req.constraints.sectionMaxPeriodsPerDay,
        sectionMaxConsecutive: sc.req.constraints.sectionMaxConsecutive,
        labRequiredConsecutive: sc.req.constraints.labRequiredConsecutive,
      });
      if (report.valid) tsValidCount++;
      else if (firstIssues.length === 0) firstIssues = report.issues.slice(0, 3);
    }

    let pyStatus = 'SKIPPED';
    let pyMs = -1;
    let pyCands = 0;
    if (sc.runPy) {
      try {
        const py = await runPythonSolver(sc.req);
        pyStatus = py.json.status;
        pyMs = Math.round(py.elapsedMs);
        pyCands = py.json.candidates?.length ?? 0;
      } catch {
        pyStatus = 'UNAVAILABLE';
      }
    }

    rows.push({
      scenario: sc.label,
      tsStatus: tsRes.status,
      tsMs,
      tsCandidates: tsRes.candidates.length,
      tsValidCount,
      firstIssues,
      pyStatus,
      pyMs,
      pyCandidates: pyCands,
    });
  }

  console.log('BENCHMARK_RESULTS=' + JSON.stringify(rows, null, 2));
  console.log('POOL_STATS=' + JSON.stringify(pool.getStats(), null, 2));
  await pool.shutdown();
}

void main();
