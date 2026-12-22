from fastapi import FastAPI
from pydantic import BaseModel

from .cp_sat_solver import SOLVER_VERSION, solve_timetable
from .models import SolverSolveRequest, SolverSolveResponse
from .settings import settings

app = FastAPI(title="Slotly Solver", version="0.1.0")


class HealthResponse(BaseModel):
    status: str
    service: str
    version: str
    solverVersion: str
    defaultSeed: int


@app.get("/health", response_model=HealthResponse)
def health() -> HealthResponse:
    return HealthResponse(
        status="ok",
        service="slotly-solver",
        version="0.1.0",
        solverVersion=SOLVER_VERSION,
        defaultSeed=settings.solver_default_seed,
    )


@app.post("/solve", response_model=SolverSolveResponse)
def solve(req: SolverSolveRequest) -> SolverSolveResponse:
    return solve_timetable(req)
