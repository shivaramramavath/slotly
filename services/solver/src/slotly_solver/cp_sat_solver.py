from __future__ import annotations

import json
import time
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass
from typing import Any

from ortools.sat.python import cp_model

from .models import (
    SolverBlueprintSubject,
    SolverCandidate,
    SolverCell,
    SolverFaculty,
    SolverFailureDetail,
    SolverFailureSuggestion,
    SolverRoom,
    SolverSection,
    SolverSolveRequest,
    SolverSolveResponse,
    SolverSubject,
)

SOLVER_VERSION = "ortools-cpsat-9.15"

PRIORITY_WEIGHT = {"High": 6, "Medium": 3, "Low": 1}


@dataclass(frozen=True)
class Requirement:
    sec: SolverSection
    bp_sub: SolverBlueprintSubject
    sub: SolverSubject
    fac: SolverFaculty
    block_len: int
    blocks_needed: int
    compatible_rooms: tuple[SolverRoom, ...]


class CancelCheckCallback(cp_model.CpSolverSolutionCallback):
    def __init__(self, redis_client: Any, cancel_key: str) -> None:
        super().__init__()
        self._redis = redis_client
        self._cancel_key = cancel_key
        self._last_check = 0.0
        self.cancelled = False

    def on_solution_callback(self) -> None:
        now = time.monotonic()
        if self._redis is not None and now - self._last_check >= 0.2:
            self._last_check = now
            try:
                if self._redis.get(self._cancel_key):
                    self.cancelled = True
                    self.StopSearch()
            except Exception:
                pass


def _is_cancelled(redis_client: Any, cancel_key: str) -> bool:
    if redis_client is None:
        return False
    try:
        return bool(redis_client.get(cancel_key))
    except Exception:
        return False


def _publish_progress(
    redis_client: Any,
    run_id: str,
    payload: dict[str, Any],
) -> None:
    if redis_client is None:
        return
    try:
        redis_client.publish(f"slotly:gen_progress:{run_id}", json.dumps(payload))
    except Exception:
        pass


def _compatible_rooms(
    sec: SolverSection,
    sub: SolverSubject,
    rooms: list[SolverRoom],
) -> tuple[SolverRoom, ...]:
    is_lab_or_spec = sub.requiredRoomType in ("LAB", "SPECIALIST")
    if sec.fixedRoomId and not is_lab_or_spec:
        fixed = [r for r in rooms if r.id == sec.fixedRoomId and not r.archived]
        if fixed:
            return tuple(fixed)

    matched: list[SolverRoom] = []
    req_eq = set(sub.requiredEquipment)
    for r in rooms:
        if r.archived:
            continue
        if r.capacity < sec.strength:
            continue
        if sub.requiredRoomType and sub.requiredRoomType != "ANY":
            both_regular = sub.requiredRoomType in ("CLASSROOM", "LECTURE") and r.type in (
                "CLASSROOM",
                "LECTURE",
            )
            if not both_regular and r.type != sub.requiredRoomType:
                continue
        if not req_eq.issubset(set(r.equipment)):
            continue
        matched.append(r)
    return tuple(matched)


def _build_requirements(
    req: SolverSolveRequest,
) -> tuple[list[Requirement], SolverFailureDetail | None]:
    fac_map = {f.id: f for f in req.faculty}
    sub_map = {s.id: s for s in req.subjects}
    requirements: list[Requirement] = []

    for bp_sub in req.blueprintSubjects:
        if not bp_sub.isRequired:
            continue
        sub = sub_map.get(bp_sub.subjectId)
        if sub is None:
            continue
        fac = fac_map.get(bp_sub.assignedFacultyId or "")
        if fac is None:
            return [], SolverFailureDetail(
                category="FACULTY_ASSIGNMENT_FAILURE",
                title="Faculty assignment missing",
                reason=f"{bp_sub.name} does not have an assigned faculty member.",
                sections=[s.name for s in req.sections],
                subject=bp_sub.name,
                suggestions=[
                    SolverFailureSuggestion(
                        label="Assign qualified faculty",
                        actionLabel="Open Blueprint",
                        hrefSuffix="/blueprint?step=3",
                    ),
                ],
            )
        target_sections = (
            [s for s in req.sections if s.sectionId == bp_sub.sectionId]
            if bp_sub.sectionId and bp_sub.sectionId != "ALL"
            else req.sections
        )
        block_len = (
            max(2, req.constraints.labRequiredConsecutive)
            if sub.requiredRoomType == "LAB"
            else max(1, bp_sub.consecutivePeriods)
        )
        blocks_needed = max(1, bp_sub.periodsPerWeek // block_len)

        for sec in target_sections:
            rooms = _compatible_rooms(sec, sub, req.rooms)
            if not rooms:
                return [], SolverFailureDetail(
                    category="ROOM_ALLOCATION_FAILURE",
                    title="Room allocation could not finish",
                    reason=(
                        f"No compatible {sub.requiredRoomType.lower()} room fits "
                        f"{sec.name} ({sec.strength} students) for {sub.name}."
                    ),
                    sections=[sec.name],
                    subject=sub.name,
                    faculty=fac.name,
                    suggestions=[
                        SolverFailureSuggestion(
                            label=f"Add a compatible {sub.requiredRoomType.lower()} room",
                            actionLabel="Open Resource Library",
                            hrefSuffix="/resources",
                        ),
                        SolverFailureSuggestion(
                            label="Adjust section strength or room assignment",
                            actionLabel="Open Blueprint",
                            hrefSuffix="/blueprint?step=3",
                        ),
                        SolverFailureSuggestion(
                            label="Check Blueprint validation again",
                            actionLabel="Review Validation",
                            hrefSuffix="/validate",
                        ),
                    ],
                )
            requirements.append(
                Requirement(
                    sec=sec,
                    bp_sub=bp_sub,
                    sub=sub,
                    fac=fac,
                    block_len=block_len,
                    blocks_needed=blocks_needed,
                    compatible_rooms=rooms,
                )
            )
    return requirements, None


def _decompose_components(requirements: list[Requirement]) -> list[list[Requirement]]:
    """Group requirements into independent connected components sharing faculty or rooms."""
    n = len(requirements)
    if n <= 1:
        return [requirements] if requirements else []

    parent = list(range(n))

    def find(x: int) -> int:
        while parent[x] != x:
            parent[x] = parent[parent[x]]
            x = parent[x]
        return x

    def union(a: int, b: int) -> None:
        ra, rb = find(a), find(b)
        if ra != rb:
            parent[rb] = ra

    by_sec: dict[str, list[int]] = defaultdict(list)
    by_fac: dict[str, list[int]] = defaultdict(list)
    by_room: dict[str, list[int]] = defaultdict(list)

    for idx, r in enumerate(requirements):
        by_sec[r.sec.sectionId].append(idx)
        by_fac[r.fac.id].append(idx)
        for rm in r.compatible_rooms:
            by_room[rm.id].append(idx)

    for group in (*by_sec.values(), *by_fac.values(), *by_room.values()):
        for i in range(1, len(group)):
            union(group[0], group[i])

    comps: dict[int, list[Requirement]] = defaultdict(list)
    for idx, r in enumerate(requirements):
        comps[find(idx)].append(r)
    return list(comps.values())


def _solve_component(
    comp_reqs: list[Requirement],
    req: SolverSolveRequest,
    variant_idx: int,
    seed: int,
    redis_client: Any,
    cancel_key: str,
    with_assumptions: bool = False,
) -> tuple[int, list[SolverCell], float, float, list[int], bool]:
    model = cp_model.CpModel()
    days = req.workingDays
    periods = list(range(1, req.periodsPerDay + 1))

    fac_unavail = {
        f.id: {(u.day, u.period) for u in f.unavailableSlots} for f in req.faculty
    }
    room_unavail = {
        r.id: {(u.day, u.period) for u in r.unavailableSlots} for r in req.rooms
    }

    # Decision variables: start_vars[(req_idx, d_idx, p, room_id)] -> BoolVar
    start_vars: dict[tuple[int, int, int, str], cp_model.IntVar] = {}
    # Occupancy lists for (sec, d, p), (fac, d, p), (room, d, p)
    sec_slot_vars: dict[tuple[str, int, int], list[cp_model.IntVar]] = defaultdict(list)
    fac_slot_vars: dict[tuple[str, int, int], list[cp_model.IntVar]] = defaultdict(list)
    room_slot_vars: dict[tuple[str, int, int], list[cp_model.IntVar]] = defaultdict(list)
    req_vars_by_idx: dict[int, list[cp_model.IntVar]] = defaultdict(list)
    fac_total_vars: dict[str, list[cp_model.IntVar]] = defaultdict(list)
    assumption_vars: list[cp_model.IntVar] = []
    assumption_to_req_idx: dict[int, int] = {}

    for r_idx, r in enumerate(comp_reqs):
        f_unav = fac_unavail.get(r.fac.id, set())
        for d_idx, day in enumerate(days):
            for p in periods:
                if p + r.block_len - 1 > req.periodsPerDay:
                    continue
                if any((day, p + offset) in f_unav for offset in range(r.block_len)):
                    continue
                for rm in r.compatible_rooms:
                    rm_unav = room_unavail.get(rm.id, set())
                    if any((day, p + offset) in rm_unav for offset in range(r.block_len)):
                        continue
                    v = model.NewBoolVar(f"x_{r_idx}_{d_idx}_{p}_{rm.id}")
                    start_vars[(r_idx, d_idx, p, rm.id)] = v
                    req_vars_by_idx[r_idx].append(v)
                    for offset in range(r.block_len):
                        sec_slot_vars[(r.sec.sectionId, d_idx, p + offset)].append(v)
                        fac_slot_vars[(r.fac.id, d_idx, p + offset)].append(v)
                        room_slot_vars[(rm.id, d_idx, p + offset)].append(v)
                        fac_total_vars[r.fac.id].append(v)

        if with_assumptions:
            a = model.NewBoolVar(f"assume_req_{r_idx}")
            model.AddAssumption(a)
            assumption_vars.append(a)
            assumption_to_req_idx[a.Index()] = r_idx
            model.Add(sum(req_vars_by_idx[r_idx]) == r.blocks_needed).OnlyEnforceIf(a)
        else:
            model.Add(sum(req_vars_by_idx[r_idx]) == r.blocks_needed)

    # No-overlap constraints
    for vs in sec_slot_vars.values():
        if len(vs) > 1:
            model.AddAtMostOne(vs)
    for vs in fac_slot_vars.values():
        if len(vs) > 1:
            model.AddAtMostOne(vs)
    for vs in room_slot_vars.values():
        if len(vs) > 1:
            model.AddAtMostOne(vs)

    # Faculty workload hard limit when enabled
    if req.constraints.workloadHardLimitEnabled:
        fac_max_map = {f.id: f.maxPeriods for f in req.faculty}
        for fac_id, vs in fac_total_vars.items():
            max_p = fac_max_map.get(fac_id, 20)
            model.Add(sum(vs) <= max_p)

    # Section & faculty daily limits
    sec_day_vars: dict[tuple[str, int], list[cp_model.IntVar]] = defaultdict(list)
    for (sec_id, d_idx, _p), vs in sec_slot_vars.items():
        sec_day_vars[(sec_id, d_idx)].extend(vs)
    for vs in sec_day_vars.values():
        if len(vs) > req.constraints.sectionMaxPeriodsPerDay:
            model.Add(sum(vs) <= req.constraints.sectionMaxPeriodsPerDay)

    fac_day_vars: dict[tuple[str, int], list[cp_model.IntVar]] = defaultdict(list)
    for (fac_id, d_idx, _p), vs in fac_slot_vars.items():
        fac_day_vars[(fac_id, d_idx)].extend(vs)
    for vs in fac_day_vars.values():
        if len(vs) > req.constraints.facultyMaxPeriodsPerDay:
            model.Add(sum(vs) <= req.constraints.facultyMaxPeriodsPerDay)

    # Soft objective: minimize gaps, prefer earlier periods, avoid last-period labs
    if not with_assumptions:
        gap_weight = PRIORITY_WEIGHT[req.priorities.studentGaps]
        lab_weight = PRIORITY_WEIGHT[req.priorities.labScheduling]
        dist_weight = PRIORITY_WEIGHT[req.priorities.evenDistribution]
        obj_terms: list[cp_model.LinearExpr] = []

        for (r_idx, d_idx, p, _rm_id), v in start_vars.items():
            r = comp_reqs[r_idx]
            # Variant diversity via deterministic slot weight
            shift = (d_idx + variant_idx) % max(1, len(days))
            score = gap_weight * p + dist_weight * shift
            if r.sub.requiredRoomType == "LAB" and p + r.block_len - 1 == req.periodsPerDay:
                score += lab_weight * 5
            obj_terms.append(score * v)

        if obj_terms:
            model.Minimize(sum(obj_terms))

    solver = cp_model.CpSolver()
    solver.parameters.max_time_in_seconds = max(1.0, float(req.timeLimitSeconds))
    solver.parameters.random_seed = seed
    solver.parameters.num_search_workers = 1

    cb = CancelCheckCallback(redis_client, cancel_key)
    status = solver.Solve(model, cb)

    if with_assumptions and status == cp_model.INFEASIBLE:
        core_indices = [
            assumption_to_req_idx[idx]
            for idx in solver.SufficientAssumptionsForInfeasibility()
            if idx in assumption_to_req_idx
        ]
        return status, [], solver.WallTime() * 1000.0, 0.0, core_indices, cb.cancelled

    cells: list[SolverCell] = []
    if status in (cp_model.OPTIMAL, cp_model.FEASIBLE):
        for (r_idx, d_idx, p, rm_id), v in start_vars.items():
            if solver.BooleanValue(v):
                r = comp_reqs[r_idx]
                day = days[d_idx]
                for offset in range(r.block_len):
                    cells.append(
                        SolverCell(
                            sectionId=r.sec.sectionId,
                            day=day,
                            period=p + offset,
                            subjectId=r.sub.id,
                            facultyId=r.fac.id,
                            roomId=rm_id,
                            locked=False,
                        )
                    )

    is_ok = status in (cp_model.OPTIMAL, cp_model.FEASIBLE)
    obj_val = float(solver.ObjectiveValue()) if is_ok else 0.0
    return status, cells, solver.WallTime() * 1000.0, obj_val, [], cb.cancelled


def _diagnose_infeasibility(
    comp_reqs: list[Requirement],
    req: SolverSolveRequest,
    core_indices: list[int],
) -> SolverFailureDetail:
    core_reqs = [comp_reqs[i] for i in core_indices] if core_indices else comp_reqs
    sections = sorted({r.sec.name for r in core_reqs})
    subjects = sorted({r.sub.name for r in core_reqs})
    faculties = sorted({r.fac.name for r in core_reqs})
    shared_rooms = sorted({rm.name for r in core_reqs for rm in r.compatible_rooms})
    room_str = shared_rooms[0] if len(shared_rooms) == 1 else ", ".join(shared_rooms[:2])

    is_lab_clash = any(r.sub.requiredRoomType == "LAB" for r in core_reqs)
    if is_lab_clash and room_str:
        reason = (
            f"{room_str} was the only compatible lab for {' and '.join(sections)}; "
            "no candidate could share it without a clash."
        )
        category = "ROOM_ALLOCATION_FAILURE"
        title = "Room allocation could not finish"
        period = "All remaining lab periods"
    else:
        reason = (
            f"Could not schedule {', '.join(subjects)} for {', '.join(sections)} "
            "within the available periods and resource limits."
        )
        category = "SCHEDULING_INFEASIBLE"
        title = "Scheduling could not finish"
        period = "All available periods"

    return SolverFailureDetail(
        category=category,
        title=title,
        reason=reason,
        sections=sections,
        subject=subjects[0] if subjects else None,
        faculty=faculties[0] if faculties else None,
        room=room_str or None,
        period=period,
        suggestions=[
            SolverFailureSuggestion(
                label=f"Add another compatible {'lab' if is_lab_clash else 'room'}",
                actionLabel="Open Resource Library",
                hrefSuffix="/resources",
            ),
            SolverFailureSuggestion(
                label=f"Split {subjects[0] if subjects else 'subject'} into shorter sessions",
                actionLabel="Open Blueprint",
                hrefSuffix="/blueprint?step=2",
            ),
            SolverFailureSuggestion(
                label="Check Blueprint validation again",
                actionLabel="Review Validation",
                hrefSuffix="/validate",
            ),
        ],
    )


def solve_timetable(req: SolverSolveRequest) -> SolverSolveResponse:
    redis_client = None
    if req.redisUrl:
        try:
            import redis

            redis_client = redis.from_url(req.redisUrl, decode_responses=True)
        except Exception:
            redis_client = None

    cancel_key = f"slotly:gen_cancel:{req.runId}"
    logs: list[str] = []

    if _is_cancelled(redis_client, cancel_key):
        return SolverSolveResponse(
            status="CANCELLED",
            snapshotHash=req.snapshotHash,
            solverVersion=SOLVER_VERSION,
            seed=req.seed,
            logs=["Run cancelled before solve started."],
        )

    requirements, early_failure = _build_requirements(req)
    if early_failure is not None:
        return SolverSolveResponse(
            status="INFEASIBLE",
            snapshotHash=req.snapshotHash,
            solverVersion=SOLVER_VERSION,
            seed=req.seed,
            failure=early_failure,
            partialFailedSections=[s.sectionId for s in req.sections],
            logs=[early_failure.reason],
        )

    components = _decompose_components(requirements)
    logs.append(f"Decomposed {len(req.sections)} sections into {len(components)} component(s).")
    _publish_progress(
        redis_client,
        req.runId,
        {
            "runId": req.runId,
            "stageIndex": 3,
            "stageName": "Candidate timetable generation",
            "percent": 38,
            "log": logs[-1],
        },
    )

    candidates: list[SolverCandidate] = []
    option_letters = ["A", "B", "C", "D", "E"]

    for variant_idx in range(req.alternatives):
        if _is_cancelled(redis_client, cancel_key):
            return SolverSolveResponse(
                status="CANCELLED",
                snapshotHash=req.snapshotHash,
                solverVersion=SOLVER_VERSION,
                seed=req.seed,
                candidates=candidates,
                logs=logs + ["Run cancelled mid-generation."],
            )

        variant_seed = req.seed + variant_idx * 97
        all_cells: list[SolverCell] = []
        total_ms = 0.0
        total_obj = 0.0
        partial = False
        allocated_secs: set[str] = set()
        failed_secs: set[str] = set()

        def solve_comp(
            comp: list[Requirement],
            v_idx: int = variant_idx,
            v_seed: int = variant_seed,
        ) -> tuple[int, list[SolverCell], float, float, list[int], bool]:
            return _solve_component(
                comp,
                req,
                v_idx,
                v_seed,
                redis_client,
                cancel_key,
                with_assumptions=False,
            )

        if len(components) > 1:
            with ThreadPoolExecutor(max_workers=min(4, len(components))) as pool:
                results = list(pool.map(solve_comp, components))
        else:
            results = [solve_comp(c) for c in components]

        for comp, (status, cells, ms, obj, _core, was_cancelled) in zip(
            components, results, strict=True
        ):
            total_ms += ms
            total_obj += obj
            if was_cancelled:
                return SolverSolveResponse(
                    status="CANCELLED",
                    snapshotHash=req.snapshotHash,
                    solverVersion=SOLVER_VERSION,
                    seed=req.seed,
                    candidates=candidates,
                    logs=logs + ["Solver stopped on cancel signal."],
                )
            if status == cp_model.INFEASIBLE:
                # Run assumption-literal UNSAT core on failing component
                _st, _c, _ms, _o, core_idx, _canc = _solve_component(
                    comp,
                    req,
                    variant_idx,
                    variant_seed,
                    redis_client,
                    cancel_key,
                    with_assumptions=True,
                )
                failure = _diagnose_infeasibility(comp, req, core_idx)
                all_secs = {s.sectionId for s in req.sections}
                for r in comp:
                    failed_secs.add(r.sec.sectionId)
                partial_alloc = sorted(allocated_secs - failed_secs)
                if not partial_alloc and len(all_secs) > len(failed_secs):
                    partial_alloc = sorted(all_secs - failed_secs)
                logs.append(f"Stage 4 failed: {failure.reason}")
                return SolverSolveResponse(
                    status="INFEASIBLE",
                    snapshotHash=req.snapshotHash,
                    solverVersion=SOLVER_VERSION,
                    seed=req.seed,
                    failure=failure,
                    partialAllocatedSections=partial_alloc,
                    partialFailedSections=sorted(failed_secs),
                    logs=logs,
                )
            if status not in (cp_model.OPTIMAL, cp_model.FEASIBLE):
                partial = True
                for r in comp:
                    failed_secs.add(r.sec.sectionId)
            else:
                all_cells.extend(cells)
                for r in comp:
                    allocated_secs.add(r.sec.sectionId)

        if partial:
            return SolverSolveResponse(
                status="PARTIAL",
                snapshotHash=req.snapshotHash,
                solverVersion=SOLVER_VERSION,
                seed=req.seed,
                candidates=[
                    SolverCandidate(
                        optionKey=option_letters[variant_idx],
                        seed=variant_seed,
                        cells=all_cells,
                        solveTimeMs=round(total_ms, 2),
                        objectiveValue=total_obj,
                        partial=True,
                    )
                ],
                partialAllocatedSections=sorted(allocated_secs),
                partialFailedSections=sorted(failed_secs),
                logs=logs + [
                    "Time limit reached before full allocation; returning partial result."
                ],
            )

        opt_key = option_letters[variant_idx]
        candidates.append(
            SolverCandidate(
                optionKey=opt_key,
                seed=variant_seed,
                cells=all_cells,
                solveTimeMs=round(total_ms, 2),
                objectiveValue=total_obj,
                partial=False,
            )
        )
        logs.append(f"Generated Option {opt_key} ({len(all_cells)} periods in {total_ms:.0f}ms).")
        _publish_progress(
            redis_client,
            req.runId,
            {
                "runId": req.runId,
                "stageIndex": 4,
                "stageName": "Faculty, room and section allocation",
                "percent": 45 + int(((variant_idx + 1) / req.alternatives) * 20),
                "log": logs[-1],
            },
        )

    return SolverSolveResponse(
        status="COMPLETED",
        snapshotHash=req.snapshotHash,
        solverVersion=SOLVER_VERSION,
        seed=req.seed,
        candidates=candidates,
        logs=logs,
    )
