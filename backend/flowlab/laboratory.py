from time import monotonic

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

from flowlab.contracts import InputModel, QueuePoint, QueueTrace, SimulationConfig
from flowlab.simulation import ClosingState, SimulationDeadlineExceeded, run_replication

router = APIRouter(prefix="/api/laboratory", tags=["laboratory"])
TRACE_TIMEOUT_SECONDS = 10


class TraceRequest(InputModel):
    config: SimulationConfig
    station_id: str = Field(min_length=1, max_length=64)


class TraceResult(BaseModel):
    points: list[QueuePoint]
    waiting: int
    in_service: int


@router.post("/trace")
def laboratory_trace(payload: TraceRequest) -> TraceResult:
    config = payload.config
    if (
        len(config.stations) > 3
        or config.replications != 1
        or config.arrivals.limit > 500
        or config.horizon_minutes > 480
    ):
        raise HTTPException(
            status_code=422,
            detail="La traza admite una réplica, hasta 3 estaciones, 500 llegadas y 480 minutos.",
        )
    if not any(s.id == payload.station_id for s in config.stations):
        raise HTTPException(status_code=422, detail="La estación no existe en el modelo.")
    queue = QueueTrace(station_id=payload.station_id)
    closing = ClosingState()
    try:
        run = run_replication(
            config,
            config.seed,
            queue=queue,
            closing=closing,
            deadline=monotonic() + TRACE_TIMEOUT_SECONDS,
        )
    except SimulationDeadlineExceeded:
        raise HTTPException(status_code=503, detail="La traza superó el tiempo máximo.") from None
    if closing.waiting + closing.in_service != run.pending:
        raise RuntimeError("El recuento al cierre no coincide con las entidades pendientes.")
    return TraceResult(points=queue.points, waiting=closing.waiting, in_service=closing.in_service)
