from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, Field


class UnavailableSlot(BaseModel):
    day: str
    period: int


class SolverFaculty(BaseModel):
    id: str
    facultyId: str
    name: str
    department: str = ""
    qualifiedSubjectIds: list[str] = Field(default_factory=list)
    maxPeriods: int = 20
    unavailableSlots: list[UnavailableSlot] = Field(default_factory=list)
    archived: bool = False


class SolverSubject(BaseModel):
    id: str
    code: str
    name: str
    requiredRoomType: str = "CLASSROOM"
    requiredEquipment: list[str] = Field(default_factory=list)
    archived: bool = False


class SolverRoom(BaseModel):
    id: str
    name: str
    type: str = "CLASSROOM"
    capacity: int = 60
    equipment: list[str] = Field(default_factory=list)
    unavailableSlots: list[UnavailableSlot] = Field(default_factory=list)
    archived: bool = False


class SolverSection(BaseModel):
    sectionId: str
    name: str
    strength: int
    fixedRoomId: str | None = None


class SolverBlueprintSubject(BaseModel):
    subjectId: str
    code: str
    name: str
    sectionId: str | None = None
    periodsPerWeek: int
    consecutivePeriods: int = 1
    isRequired: bool = True
    assignedFacultyId: str | None = None


class SolverConstraints(BaseModel):
    workloadHardLimitEnabled: bool = True
    facultyMaxPeriodsPerDay: int = 6
    facultyMaxConsecutive: int = 4
    sectionMaxPeriodsPerDay: int = 6
    sectionMaxConsecutive: int = 4
    labRequiredConsecutive: int = 2


class SolverPriorities(BaseModel):
    workloadBalance: Literal["High", "Medium", "Low"] = "High"
    studentGaps: Literal["High", "Medium", "Low"] = "Medium"
    evenDistribution: Literal["High", "Medium", "Low"] = "Medium"
    roomUtilization: Literal["High", "Medium", "Low"] = "Medium"
    labScheduling: Literal["High", "Medium", "Low"] = "High"


class SolverSolveRequest(BaseModel):
    runId: str = "R-001"
    snapshotHash: str
    workingDays: list[str] = Field(default_factory=lambda: ["Mon", "Tue", "Wed", "Thu", "Fri"])
    periodsPerDay: int = 6
    alternatives: int = Field(default=3, ge=1, le=5)
    timeLimitSeconds: int = Field(default=30, ge=1, le=900)
    seed: int = 42
    redisUrl: str | None = None
    faculty: list[SolverFaculty]
    subjects: list[SolverSubject]
    rooms: list[SolverRoom]
    sections: list[SolverSection]
    blueprintSubjects: list[SolverBlueprintSubject]
    constraints: SolverConstraints = Field(default_factory=SolverConstraints)
    priorities: SolverPriorities = Field(default_factory=SolverPriorities)


class SolverCell(BaseModel):
    sectionId: str
    day: str
    period: int
    subjectId: str
    facultyId: str
    roomId: str
    locked: bool = False


class SolverCandidate(BaseModel):
    optionKey: str
    seed: int
    cells: list[SolverCell]
    solveTimeMs: float
    objectiveValue: float
    partial: bool = False


class SolverFailureSuggestion(BaseModel):
    label: str
    actionLabel: str
    hrefSuffix: str


class SolverFailureDetail(BaseModel):
    category: str
    title: str
    reason: str
    sections: list[str] = Field(default_factory=list)
    subject: str | None = None
    faculty: str | None = None
    room: str | None = None
    period: str | None = None
    suggestions: list[SolverFailureSuggestion] = Field(default_factory=list)


class SolverSolveResponse(BaseModel):
    status: Literal["COMPLETED", "INFEASIBLE", "PARTIAL", "CANCELLED"]
    snapshotHash: str
    solverVersion: str
    seed: int
    candidates: list[SolverCandidate] = Field(default_factory=list)
    failure: SolverFailureDetail | None = None
    partialAllocatedSections: list[str] = Field(default_factory=list)
    partialFailedSections: list[str] = Field(default_factory=list)
    logs: list[str] = Field(default_factory=list)
