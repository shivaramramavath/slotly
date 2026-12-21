from fastapi import FastAPI
from pydantic import BaseModel

from .cp_sat_solver import SOLVER_VERSION, solve_timetable
from .models import SolverSolveRequest, SolverSolveResponse

app = FastAPI(title="Slotly Solver", version="0.1.0")


class HealthResponse(BaseModel):
    status: str
    service: str
    version: str
    solverVersion: str


@app.get("/health", response_model=HealthResponse)
def health() -> HealthResponse:
    return HealthResponse(
        status="ok",
        service="slotly-solver",
        version="0.1.0",
        solverVersion=SOLVER_VERSION,
    )


@app.post("/solve", response_model=SolverSolveResponse)
def solve(req: SolverSolveRequest) -> SolverSolveResponse:
    return solve_timetable(req)
