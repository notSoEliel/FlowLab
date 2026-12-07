from fastapi import APIRouter

from flowlab.contracts import (
    Arrivals,
    ClinicDemoRequest,
    ClinicDemoResult,
    Constant,
    QueueTrace,
    SimulationConfig,
    Station,
)
from flowlab.simulation import simulate

router = APIRouter(prefix="/api/demos")
CONSULTATION = "consulta"


@router.post("/clinica")
def clinic_demo(request: ClinicDemoRequest) -> ClinicDemoResult:
    stations = [
        ("recepcion", "Recepción", 2, 4),
        (CONSULTATION, "Consulta", request.capacity, 8),
        ("alta", "Alta", 1, 3),
    ]
    config = SimulationConfig(
        schema_version=1,
        horizon_minutes=120,
        seed=42,
        replications=1,
        arrivals=Arrivals(interval=Constant(kind="constant", minutes=6), limit=40),
        stations=[
            Station(
                id=station_id,
                name=name,
                capacity=capacity,
                service=Constant(kind="constant", minutes=duration),
            )
            for station_id, name, capacity, duration in stations
        ],
    )
    queue = QueueTrace(station_id=CONSULTATION)
    result = simulate(config, queue=queue)
    return ClinicDemoResult(config=config, result=result, queue=queue)
