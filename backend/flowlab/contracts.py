from typing import Annotated, Literal, Self

from pydantic import BaseModel, ConfigDict, Field, StringConstraints, model_validator
from pydantic_core import PydanticCustomError

SEED_COUNT = 2**32
MAX_VISITS = 100_000

Minutes = Annotated[float, Field(ge=0.001, le=10_080)]
Seed = Annotated[int, Field(ge=0, lt=SEED_COUNT)]
SchemaVersion = Annotated[int, Field(ge=1, le=1)]


class InputModel(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True, allow_inf_nan=False)


class Constant(InputModel):
    kind: Literal["constant"]
    minutes: Minutes


class Exponential(InputModel):
    kind: Literal["exponential"]
    mean_minutes: Minutes


Distribution = Annotated[Constant | Exponential, Field(discriminator="kind")]


class Arrivals(InputModel):
    interval: Distribution | None
    limit: Annotated[int, Field(ge=0, le=5_000)]


class Station(InputModel):
    id: Annotated[str, StringConstraints(min_length=1, max_length=64, pattern=r"^[A-Za-z0-9_-]+$")]
    name: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=80)]
    capacity: Annotated[int, Field(ge=1, le=64)]
    service: Distribution


class SimulationConfig(InputModel):
    schema_version: SchemaVersion
    horizon_minutes: Minutes
    seed: Seed
    replications: Annotated[int, Field(ge=1, le=32)]
    arrivals: Arrivals
    stations: Annotated[list[Station], Field(min_length=1, max_length=12)]

    @model_validator(mode="after")
    def validate_process(self) -> Self:
        if len({station.id for station in self.stations}) != len(self.stations):
            raise PydanticCustomError("duplicate_station_id", "Identificador de estación repetido.")
        if self.arrivals.interval is not None:
            visits = self.arrivals.limit * len(self.stations) * self.replications
            if visits > MAX_VISITS:
                raise PydanticCustomError("visit_budget_exceeded", "Demasiadas visitas posibles.")
        return self


class StationResult(BaseModel):
    id: str
    name: str
    utilization: float
    mean_queue_length: float
    max_queue_length: int


class ReplicationResult(BaseModel):
    seed: int
    admitted: int
    completed: int
    pending: int
    throughput_per_hour: float
    mean_wait_minutes: float | None
    mean_time_in_system_minutes: float | None
    stations: list[StationResult]


class Summary(BaseModel):
    completed_mean: float
    pending_mean: float
    throughput_mean_per_hour: float
    throughput_sd_per_hour: float | None
    mean_wait_minutes: float | None
    mean_time_in_system_minutes: float | None


class SimulationResult(BaseModel):
    schema_version: Literal[1] = 1
    horizon_minutes: float
    seed: int
    replications: list[ReplicationResult]
    summary: Summary


class ClinicDemoRequest(InputModel):
    capacity: Annotated[int, Field(ge=1, le=2)]


class QueuePoint(BaseModel):
    minute: float
    waiting: int


class QueueTrace(BaseModel):
    station_id: str
    points: list[QueuePoint] = Field(default_factory=list)


class ClinicDemoResult(BaseModel):
    config: SimulationConfig
    result: SimulationResult
    queue: QueueTrace
