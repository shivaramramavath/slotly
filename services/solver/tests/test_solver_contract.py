from __future__ import annotations

import json
import random
import subprocess
from pathlib import Path

from fastapi.testclient import TestClient

from slotly_solver.cp_sat_solver import solve_timetable
from slotly_solver.main import app
from slotly_solver.models import (
    SolverBlueprintSubject,
    SolverFaculty,
    SolverRoom,
    SolverSection,
    SolverSolveRequest,
    SolverSubject,
)

ROOT = Path(__file__).resolve().parents[3]
GOLDEN_PATH = ROOT / "packages" / "validation" / "fixtures" / "candidate-golden.json"


def _validate_with_ts_engine(snapshot: dict, state: dict, cells: list[dict]) -> dict:
    script = (
        "import { evaluateCandidate } from './packages/validation/dist/index.js';"
        "const input = JSON.parse(process.argv[1]);"
        "const report = evaluateCandidate(input.snapshot, input.state, input.cells);"
        "console.log(JSON.stringify(report));"
    )
    payload = json.dumps({"snapshot": snapshot, "state": state, "cells": cells})
    proc = subprocess.run(
        ["node", "--input-type=module", "-e", script, payload],
        cwd=str(ROOT),
        capture_output=True,
        text=True,
        check=True,
    )
    return json.loads(proc.stdout)


def test_golden_cse_feasible_passes_ts_validation_and_is_deterministic() -> None:
    golden = json.loads(GOLDEN_PATH.read_text(encoding="utf-8"))
    cse = golden["cseFeasible"]
    snap = cse["snapshot"]
    state = cse["state"]

    req = SolverSolveRequest(
        runId="R-TEST-CSE",
        snapshotHash="hash-cse-1",
        workingDays=snap["workingDays"],
        periodsPerDay=snap["periodsPerDay"],
        alternatives=3,
        timeLimitSeconds=10,
        seed=101,
        faculty=[SolverFaculty(**f) for f in snap["faculty"]],
        subjects=[SolverSubject(**s) for s in snap["subjects"]],
        rooms=[SolverRoom(**r) for r in snap["rooms"]],
        sections=[SolverSection(**s) for s in state["sections"]],
        blueprintSubjects=[SolverBlueprintSubject(**b) for b in state["subjects"]],
    )

    res1 = solve_timetable(req)
    res2 = solve_timetable(req)
    assert res1.status == "COMPLETED"
    assert res1.snapshotHash == "hash-cse-1"
    assert len(res1.candidates) == 3

    # Deterministic replay with same seed
    assert [c.model_dump() for c in res1.candidates[0].cells] == [
        c.model_dump() for c in res2.candidates[0].cells
    ]

    # Every candidate must pass TypeScript @slotly/validation with zero hard violations
    for cand in res1.candidates:
        report = _validate_with_ts_engine(snap, state, [c.model_dump() for c in cand.cells])
        assert report["valid"] is True, (
            f"Option {cand.optionKey} failed TS validation: {report['issues']}"
        )
        assert report["hardViolationCount"] == 0


def test_golden_ece_infeasible_returns_readable_lab_explanation() -> None:
    golden = json.loads(GOLDEN_PATH.read_text(encoding="utf-8"))
    ece = golden["eceInfeasibleLab"]
    snap = ece["snapshot"]
    state = ece["state"]

    req = SolverSolveRequest(
        runId="R-TEST-ECE",
        snapshotHash="hash-ece-1",
        workingDays=snap["workingDays"],
        periodsPerDay=snap["periodsPerDay"],
        alternatives=3,
        timeLimitSeconds=10,
        seed=7,
        faculty=[SolverFaculty(**f) for f in snap["faculty"]],
        subjects=[SolverSubject(**s) for s in snap["subjects"]],
        rooms=[SolverRoom(**r) for r in snap["rooms"]],
        sections=[SolverSection(**s) for s in state["sections"]],
        blueprintSubjects=[SolverBlueprintSubject(**b) for b in state["subjects"]],
    )

    res = solve_timetable(req)
    assert res.status == "INFEASIBLE"
    assert res.failure is not None
    assert "Computer Lab 1" in res.failure.reason
    assert "ECE-A" in res.failure.sections
    assert "ECE-B" in res.failure.sections
    assert len(res.failure.suggestions) == 3


def test_property_random_small_institutions_pass_ts_validation() -> None:
    rng = random.Random(2026)
    for trial in range(5):
        days = ["Mon", "Tue", "Wed", "Thu", "Fri"]
        periods_per_day = 5
        faculty = [
            {
                "id": f"fac_{i}",
                "facultyId": f"F-{i}",
                "name": f"Prof {i}",
                "department": "GEN",
                "qualifiedSubjectIds": ["sub_0", "sub_1", "sub_2"],
                "maxPeriods": 20,
                "unavailableCount": 0,
                "unavailableSlots": [],
                "archived": False,
            }
            for i in range(3)
        ]
        subjects = [
            {
                "id": f"sub_{i}",
                "code": f"S{i}",
                "name": f"Subject {i}",
                "requiredRoomType": "CLASSROOM",
                "requiredEquipment": [],
                "archived": False,
            }
            for i in range(3)
        ]
        rooms = [
            {
                "id": f"room_{i}",
                "name": f"Room {i}",
                "type": "CLASSROOM",
                "capacity": 60,
                "equipment": [],
                "unavailableSlots": [],
                "archived": False,
            }
            for i in range(2)
        ]
        sections = [
            {
                "sectionId": f"sec_{i}",
                "name": f"SEC-{i}",
                "strength": 50,
                "fixedRoomId": f"room_{i}",
            }
            for i in range(2)
        ]
        bp_subjects = [
            {
                "subjectId": f"sub_{i}",
                "code": f"S{i}",
                "name": f"Subject {i}",
                "periodsPerWeek": rng.randint(2, 4),
                "consecutivePeriods": 1,
                "requiredRoomType": "CLASSROOM",
                "requiredEquipment": [],
                "isRequired": True,
                "assignedFacultyId": f"fac_{i}",
                "assignedRoomId": None,
                "electiveGroup": None,
            }
            for i in range(3)
        ]
        snap = {
            "workingDays": days,
            "periodsPerDay": periods_per_day,
            "faculty": faculty,
            "subjects": subjects,
            "rooms": rooms,
        }
        state = {
            "rev": 1,
            "scope": {
                "departmentIds": [],
                "programIds": [],
                "yearOfStudy": "1",
                "semester": "1",
                "academicYear": "2026",
                "term": "T1",
            },
            "sections": sections,
            "curriculumSource": "new",
            "subjects": bp_subjects,
            "missingRequiredSubjects": [],
            "overrides": {},
            "advanced": {},
            "layoutPositions": {},
        }

        req = SolverSolveRequest(
            runId=f"R-PROP-{trial}",
            snapshotHash=f"hash-{trial}",
            workingDays=days,
            periodsPerDay=periods_per_day,
            alternatives=2,
            timeLimitSeconds=10,
            seed=trial + 1,
            faculty=[SolverFaculty(**f) for f in faculty],
            subjects=[SolverSubject(**s) for s in subjects],
            rooms=[SolverRoom(**r) for r in rooms],
            sections=[SolverSection(**s) for s in sections],
            blueprintSubjects=[SolverBlueprintSubject(**b) for b in bp_subjects],
        )
        res = solve_timetable(req)
        assert res.status == "COMPLETED"
        for cand in res.candidates:
            report = _validate_with_ts_engine(snap, state, [c.model_dump() for c in cand.cells])
            assert report["valid"] is True


def test_http_solve_endpoint() -> None:
    golden = json.loads(GOLDEN_PATH.read_text(encoding="utf-8"))
    cse = golden["cseFeasible"]
    snap = cse["snapshot"]
    state = cse["state"]
    client = TestClient(app)
    resp = client.post(
        "/solve",
        json={
            "runId": "R-HTTP-1",
            "snapshotHash": "hash-http",
            "workingDays": snap["workingDays"],
            "periodsPerDay": snap["periodsPerDay"],
            "alternatives": 1,
            "timeLimitSeconds": 10,
            "seed": 42,
            "faculty": snap["faculty"],
            "subjects": snap["subjects"],
            "rooms": snap["rooms"],
            "sections": state["sections"],
            "blueprintSubjects": state["subjects"],
        },
    )
    assert resp.status_code == 200
    body = resp.json()
    assert body["status"] == "COMPLETED"
    assert body["snapshotHash"] == "hash-http"
    assert len(body["candidates"]) == 1
