from __future__ import annotations

import time

from slotly_solver.cp_sat_solver import solve_timetable
from slotly_solver.models import (
    SolverBlueprintSubject,
    SolverFaculty,
    SolverRoom,
    SolverSection,
    SolverSolveRequest,
    SolverSubject,
)


def test_benchmark_150_sections_under_budget() -> None:
    num_groups = 30
    secs_per_group = 5  # 150 sections total
    faculty: list[SolverFaculty] = []
    subjects: list[SolverSubject] = []
    rooms: list[SolverRoom] = []
    sections: list[SolverSection] = []
    bp_subjects: list[SolverBlueprintSubject] = []

    for g in range(num_groups):
        for s_idx in range(3):
            sub_id = f"sub_{g}_{s_idx}"
            fac_id = f"fac_{g}_{s_idx}"
            subjects.append(SolverSubject(id=sub_id, code=f"C{g}{s_idx}", name=f"Sub {g}-{s_idx}"))
            faculty.append(
                SolverFaculty(
                    id=fac_id,
                    facultyId=f"F-{g}-{s_idx}",
                    name=f"Prof {g}-{s_idx}",
                    qualifiedSubjectIds=[sub_id],
                    maxPeriods=25,
                )
            )
        for k in range(secs_per_group):
            sec_id = f"sec_{g}_{k}"
            room_id = f"room_{g}_{k}"
            rooms.append(SolverRoom(id=room_id, name=f"Room {g}-{k}", capacity=60))
            sections.append(
                SolverSection(sectionId=sec_id, name=f"G{g}-S{k}", strength=55, fixedRoomId=room_id)
            )
            for s_idx in range(3):
                bp_subjects.append(
                    SolverBlueprintSubject(
                        subjectId=f"sub_{g}_{s_idx}",
                        code=f"C{g}{s_idx}",
                        name=f"Sub {g}-{s_idx}",
                        sectionId=sec_id,
                        periodsPerWeek=3,
                        assignedFacultyId=f"fac_{g}_{s_idx}",
                    )
                )

    req = SolverSolveRequest(
        runId="R-BENCH-150",
        snapshotHash="hash-bench-150",
        workingDays=["Mon", "Tue", "Wed", "Thu", "Fri"],
        periodsPerDay=6,
        alternatives=1,
        timeLimitSeconds=30,
        seed=42,
        faculty=faculty,
        subjects=subjects,
        rooms=rooms,
        sections=sections,
        blueprintSubjects=bp_subjects,
    )

    t0 = time.perf_counter()
    res = solve_timetable(req)
    elapsed_ms = (time.perf_counter() - t0) * 1000.0

    assert res.status == "COMPLETED"
    assert len(res.candidates) == 1
    assert len(res.candidates[0].cells) == 150 * 3 * 3
    assert elapsed_ms < 15000.0, f"150-section solve took {elapsed_ms:.0f}ms"
    print(f"BENCHMARK_150_SECTIONS_MS={elapsed_ms:.1f}")
