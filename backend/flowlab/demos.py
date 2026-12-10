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
PACKING = "log-empaque"


def simulate_demo(
    *,
    horizon: int,
    arrival_interval: int,
    arrival_limit: int,
    stations: list[tuple[str, str, int, int]],
    observed_station: str,
) -> ClinicDemoResult:
    config = SimulationConfig(
        schema_version=1,
        horizon_minutes=horizon,
        seed=42,
        replications=1,
        arrivals=Arrivals(
            interval=Constant(kind="constant", minutes=arrival_interval), limit=arrival_limit
        ),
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
    queue = QueueTrace(station_id=observed_station)
    result = simulate(config, queue=queue)
    return ClinicDemoResult(config=config, result=result, queue=queue)


@router.post("/clinica")
def clinic_demo(request: ClinicDemoRequest) -> ClinicDemoResult:
    return simulate_demo(
        horizon=120,
        arrival_interval=6,
        arrival_limit=40,
        observed_station=CONSULTATION,
        stations=[
            ("recepcion", "Recepción", 2, 4),
            (CONSULTATION, "Consulta", request.capacity, 8),
            ("alta", "Alta", 1, 3),
        ],
    )


@router.post("/logistica")
def logistics_demo() -> ClinicDemoResult:
    return simulate_demo(
        horizon=30,
        arrival_interval=3,
        arrival_limit=10,
        observed_station=PACKING,
        stations=[
            ("log-recepcion", "Recepción", 1, 1),
            (PACKING, "Empaque", 1, 4),
            ("log-despacho", "Despacho", 1, 1),
        ],
    )
