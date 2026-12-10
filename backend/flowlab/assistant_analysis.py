from dataclasses import dataclass
from math import isfinite
from typing import Annotated, Literal

from pydantic import BaseModel, Field

from flowlab.comparison import summarize_stations
from flowlab.contracts import InputModel, SimulationConfig, SimulationResult

ObservationMetric = Literal[
    "throughput",
    "completed",
    "pending",
    "mean_wait",
    "mean_total",
    "utilization",
    "mean_queue",
    "max_queue",
]


class ObservationReference(BaseModel):
    metric: ObservationMetric
    station_id: str | None


class Observation(BaseModel):
    label: str
    value: float
    unit: str
    reference: ObservationReference | None = None


class Proposal(BaseModel):
    label: str
    detail: str


class Selection(InputModel):
    facts: Annotated[list[str], Field(min_length=2, max_length=4)]
    inference: str | None
    proposals: Annotated[list[str], Field(max_length=2)]


@dataclass(frozen=True)
class Evidence:
    facts: dict[str, Observation]
    inferences: dict[str, str]
    proposals: dict[str, Proposal]

    def selection_schema(self) -> dict:
        schema = Selection.model_json_schema()
        fields = schema["properties"]
        fields["facts"]["items"]["enum"] = list(self.facts)
        fields["facts"]["uniqueItems"] = True
        if self.inferences:
            fields["inference"]["anyOf"][0]["enum"] = list(self.inferences)
        else:
            fields["inference"] = {"type": "null"}
        if self.proposals:
            fields["proposals"]["items"]["enum"] = list(self.proposals)
            fields["proposals"]["uniqueItems"] = True
        else:
            fields["proposals"]["maxItems"] = 0
        return schema

    def choices(self) -> dict:
        # User-controlled names remain in the server-side catalogue.
        return {
            "facts": {
                key: {"value": item.value, "unit": item.unit} for key, item in self.facts.items()
            },
            "inferences": {key: "espera en la estación con mayor cola" for key in self.inferences},
            "proposals": {
                key: "probar una unidad de capacidad adicional" for key in self.proposals
            },
        }

    def verify(self, output: Selection) -> None:
        if (
            len(set(output.facts)) != len(output.facts)
            or len(set(output.proposals)) != len(output.proposals)
            or not set(output.facts) <= self.facts.keys()
            or not set(output.proposals) <= self.proposals.keys()
            or (output.inference is not None and output.inference not in self.inferences)
        ):
            raise ValueError("Referencias de interpretación inválidas.")


def evidence_for(config: SimulationConfig, result: SimulationResult) -> Evidence:
    facts: dict[str, Observation] = {}

    def add_fact(
        key: str,
        metric: ObservationMetric,
        label: str,
        value: float | None,
        unit: str,
        station_id: str | None = None,
    ) -> None:
        if value is None:
            return
        if not isfinite(value) or value < 0:
            raise ValueError("Una métrica guardada está fuera de rango.")
        facts[key] = Observation(
            label=label,
            value=value,
            unit=unit,
            reference=ObservationReference(metric=metric, station_id=station_id),
        )

    summary = result.summary
    global_facts: list[tuple[ObservationMetric, str, float | None, str]] = [
        ("throughput", "Rendimiento medio", summary.throughput_mean_per_hour, "ent./h"),
        ("completed", "Completadas por réplica", summary.completed_mean, "ent."),
        ("pending", "Pendientes por réplica", summary.pending_mean, "ent."),
        ("mean_wait", "Espera media", summary.mean_wait_minutes, "min"),
        ("mean_total", "Tiempo medio en el sistema", summary.mean_time_in_system_minutes, "min"),
    ]
    for metric, label, value, unit in global_facts:
        add_fact(metric, metric, label, value, unit)

    stations = summarize_stations(result)
    for index, station in enumerate(config.stations, start=1):
        stats = stations.get(station.id)
        if stats is None:
            raise ValueError("Faltan resultados de la estación guardada.")
        add_fact(
            f"util_{index}",
            "utilization",
            f"Utilización de {station.name}",
            stats.utilization_percent,
            "%",
            station.id,
        )
        add_fact(
            f"queue_{index}",
            "mean_queue",
            f"Cola media en {station.name}",
            stats.queue_mean,
            "ent.",
            station.id,
        )
        add_fact(
            f"peak_{index}",
            "max_queue",
            f"Cola máxima en {station.name}",
            stats.queue_max,
            "ent.",
            station.id,
        )

    inferences = {}
    proposals = {}
    bottleneck = max(config.stations, key=lambda station: stations[station.id].queue_mean)
    highest_queue = stations[bottleneck.id].queue_mean
    if highest_queue > 0:
        inferences["queue_signal"] = (
            f"La cola media en {bottleneck.name} fue de {highest_queue:.3g} entidades. "
            "Esa acumulación sugiere revisar su capacidad. "
            "La ejecución por sí sola no identifica la causa de la espera."
        )
        if bottleneck.capacity < 64:
            proposals["extra_resource"] = Proposal(
                label=f"Probar más capacidad en {bottleneck.name}",
                detail=(
                    f"La cola media observada fue de {highest_queue:.3g} entidades. "
                    f"Simula con {bottleneck.capacity + 1} recursos en esa estación. "
                    "Conserva los demás parámetros y compara la espera y el rendimiento."
                ),
            )
    return Evidence(facts, inferences, proposals)
