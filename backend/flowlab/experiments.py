from collections import OrderedDict
from collections.abc import Iterator
from contextlib import contextmanager
from math import ceil
from threading import Lock
from time import monotonic
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field, StringConstraints, field_validator

from flowlab.auth import CurrentUser, browser_request
from flowlab.comparison import Uncertainty, throughput_uncertainty_for_results
from flowlab.contracts import MAX_VISITS, InputModel, SimulationResult
from flowlab.database import Database
from flowlab.projects import ENGINE_VERSION, get_scenario
from flowlab.simulation import SimulationDeadlineExceeded, simulate

router = APIRouter(
    prefix="/api/projects", tags=["experiments"], dependencies=[Depends(browser_request)]
)

SWEEP_TIMEOUT_SECONDS = 10
OWNER_COOLDOWN_SECONDS = 3
MAX_COOLDOWNS = 128
sweep_slot = Lock()
owner_cooldowns: OrderedDict[UUID, float] = OrderedDict()

Capacity = Annotated[int, Field(ge=1, le=64)]


class CapacitySweepRequest(InputModel):
    station_id: Annotated[str, StringConstraints(min_length=1, max_length=64)]
    capacities: Annotated[list[Capacity], Field(min_length=2, max_length=5)]

    @field_validator("capacities")
    @classmethod
    def different_capacities(cls, values: list[int]) -> list[int]:
        if len(set(values)) != len(values):
            raise ValueError("Elige capacidades distintas.")
        return values


class CapacityVariant(BaseModel):
    capacity: int
    result: SimulationResult
    throughput_comparison: Uncertainty | None


class CapacitySweep(BaseModel):
    scenario_version_id: UUID
    engine_version: str
    station_id: str
    station_name: str
    baseline_capacity: int
    variants: list[CapacityVariant]


@contextmanager
def claim_sweep(owner_id: UUID) -> Iterator[None]:
    if not sweep_slot.acquire(blocking=False):
        raise HTTPException(
            status_code=429,
            detail="Hay un barrido en curso. Vuelve a intentar en unos segundos.",
            headers={"Retry-After": "1"},
        )
    try:
        now = monotonic()
        while owner_cooldowns and next(iter(owner_cooldowns.values())) <= now:
            owner_cooldowns.popitem(last=False)
        if available_at := owner_cooldowns.get(owner_id):
            raise HTTPException(
                status_code=429,
                detail="Espera unos segundos antes de iniciar otro barrido.",
                headers={"Retry-After": str(ceil(available_at - now))},
            )
        try:
            yield
        finally:
            owner_cooldowns[owner_id] = monotonic() + OWNER_COOLDOWN_SECONDS
            if len(owner_cooldowns) > MAX_COOLDOWNS:
                owner_cooldowns.popitem(last=False)
    finally:
        sweep_slot.release()


@router.post("/{project_id}/scenarios/{scenario_id}/experiments/capacity")
def capacity_sweep(
    project_id: UUID,
    scenario_id: UUID,
    payload: CapacitySweepRequest,
    db: Database,
    user: CurrentUser,
) -> CapacitySweep:
    snapshot = get_scenario(project_id, scenario_id, db, user)
    db.rollback()
    config = snapshot.config
    station = next((item for item in config.stations if item.id == payload.station_id), None)
    if station is None:
        raise HTTPException(status_code=422, detail="La estación no existe en el escenario.")
    if station.capacity not in payload.capacities:
        raise HTTPException(status_code=422, detail="Incluye la capacidad base del escenario.")
    if config.arrivals.interval is not None:
        visits = (
            len(payload.capacities)
            * config.arrivals.limit
            * len(config.stations)
            * config.replications
        )
        if visits > MAX_VISITS:
            raise HTTPException(
                status_code=422,
                detail=f"El barrido supera el límite de {MAX_VISITS} visitas posibles.",
            )

    with claim_sweep(user.id):
        deadline = monotonic() + SWEEP_TIMEOUT_SECONDS
        results = {}
        try:
            for capacity in payload.capacities:
                stations = [
                    item.model_copy(update={"capacity": capacity})
                    if item.id == station.id
                    else item
                    for item in config.stations
                ]
                alternative = config.model_copy(update={"stations": stations})
                results[capacity] = simulate(alternative, deadline=deadline)
        except SimulationDeadlineExceeded:
            raise HTTPException(
                status_code=503, detail="El barrido superó el tiempo máximo de simulación."
            ) from None

    baseline = results[station.capacity]
    return CapacitySweep(
        scenario_version_id=snapshot.scenario_version_id,
        engine_version=ENGINE_VERSION,
        station_id=station.id,
        station_name=station.name,
        baseline_capacity=station.capacity,
        variants=[
            CapacityVariant(
                capacity=capacity,
                result=result,
                throughput_comparison=None
                if capacity == station.capacity
                else (throughput_uncertainty_for_results(baseline, result, same_engine=True)),
            )
            for capacity, result in results.items()
        ],
    )
