from dataclasses import dataclass
from datetime import datetime
from math import sqrt
from statistics import mean, variance
from typing import Literal
from uuid import UUID

from pydantic import BaseModel
from scipy.special import stdtrit

from flowlab.contracts import SimulationResult

MIN_REPLICATIONS = 5
MetricKey = Literal[
    "throughput_per_hour",
    "admitted",
    "completed",
    "pending",
    "mean_wait_minutes",
    "mean_time_in_system_minutes",
]
Reason = Literal[
    "different_horizon",
    "different_engine",
    "few_replications",
    "overlapping_seeds",
    "zero_variability",
]


class RunChoice(BaseModel):
    id: UUID
    scenario_id: UUID
    scenario_name: str
    scenario_version_id: UUID
    created_at: datetime
    engine_version: str
    seed: int
    horizon_minutes: float
    replications: int
    throughput_per_hour: float


class Values(BaseModel):
    baseline: float | None
    alternative: float | None
    delta: float | None


class Metric(Values):
    key: MetricKey


class StationComparison(BaseModel):
    id: str
    baseline_name: str | None
    alternative_name: str | None
    mean_queue_length: Values
    max_queue_length: Values
    utilization_percent: Values


class Uncertainty(BaseModel):
    method: Literal["paired_t", "welch_t", "descriptive"] = "descriptive"
    reason: Reason | None = None
    lower: float | None = None
    upper: float | None = None
    confidence_level: float | None = None


class Comparison(BaseModel):
    baseline: RunChoice
    alternative: RunChoice
    baseline_seeds: list[int]
    alternative_seeds: list[int]
    baseline_throughput_sd: float | None
    alternative_throughput_sd: float | None
    metrics: list[Metric]
    stations: list[StationComparison]
    uncertainty: Uncertainty


@dataclass(frozen=True)
class SavedResult:
    choice: RunChoice
    result: SimulationResult

    def __post_init__(self) -> None:
        seeds = {item.seed for item in self.result.replications}
        if (
            not seeds
            or len(seeds) != len(self.result.replications)
            or len(seeds) != self.choice.replications
            or self.choice.seed != self.result.seed
            or self.choice.horizon_minutes != self.result.horizon_minutes
        ):
            raise ValueError("La ejecución guardada contiene metadatos inconsistentes.")


@dataclass(frozen=True)
class StationSummary:
    name: str
    queue_mean: float
    queue_max: int
    utilization_percent: float


def values(baseline: float | None, alternative: float | None) -> Values:
    delta = alternative - baseline if baseline is not None and alternative is not None else None
    return Values(baseline=baseline, alternative=alternative, delta=delta)


def confidence_interval(
    method: Literal["paired_t", "welch_t"], estimate: float, sem: float, df: float
) -> Uncertainty:
    margin = float(stdtrit(df, 0.975)) * sem
    return Uncertainty(
        method=method, lower=estimate - margin, upper=estimate + margin, confidence_level=0.95
    )


def throughput_uncertainty(baseline: SavedResult, alternative: SavedResult) -> Uncertainty:
    return throughput_uncertainty_for_results(
        baseline.result,
        alternative.result,
        same_engine=baseline.choice.engine_version == alternative.choice.engine_version,
    )


def throughput_uncertainty_for_results(
    baseline: SimulationResult,
    alternative: SimulationResult,
    *,
    same_engine: bool,
) -> Uncertainty:
    if baseline.horizon_minutes != alternative.horizon_minutes:
        return Uncertainty(reason="different_horizon")
    if not same_engine:
        return Uncertainty(reason="different_engine")

    a = {row.seed: row.throughput_per_hour for row in baseline.replications}
    b = {row.seed: row.throughput_per_hour for row in alternative.replications}
    if min(len(a), len(b)) < MIN_REPLICATIONS:
        return Uncertainty(reason="few_replications")

    if a.keys() == b.keys():
        differences = [b[seed] - a[seed] for seed in a]
        paired_variance = variance(differences)
        if paired_variance == 0:
            return Uncertainty(reason="zero_variability")
        return confidence_interval(
            "paired_t", mean(differences), sqrt(paired_variance / len(a)), len(a) - 1
        )

    if a.keys() & b.keys():
        return Uncertainty(reason="overlapping_seeds")

    base_error2 = variance(a.values()) / len(a)
    alt_error2 = variance(b.values()) / len(b)
    error2 = base_error2 + alt_error2
    if error2 == 0:
        return Uncertainty(reason="zero_variability")
    df = error2**2 / (base_error2**2 / (len(a) - 1) + alt_error2**2 / (len(b) - 1))
    return confidence_interval("welch_t", mean(b.values()) - mean(a.values()), sqrt(error2), df)


def balances(result: SimulationResult) -> dict[MetricKey, float | None]:
    summary = result.summary
    return {
        "throughput_per_hour": summary.throughput_mean_per_hour,
        "admitted": mean(row.admitted for row in result.replications),
        "completed": summary.completed_mean,
        "pending": summary.pending_mean,
        "mean_wait_minutes": summary.mean_wait_minutes,
        "mean_time_in_system_minutes": summary.mean_time_in_system_minutes,
    }


def summarize_stations(result: SimulationResult) -> dict[str, StationSummary]:
    series = {}
    for replication in result.replications:
        for station in replication.stations:
            series.setdefault(station.id, []).append(station)
    return {
        station_id: StationSummary(
            name=rows[0].name,
            queue_mean=mean(row.mean_queue_length for row in rows),
            queue_max=max(row.max_queue_length for row in rows),
            utilization_percent=100 * mean(row.utilization for row in rows),
        )
        for station_id, rows in series.items()
    }


def station_comparisons(
    baseline: SimulationResult, alternative: SimulationResult
) -> list[StationComparison]:
    a, b = summarize_stations(baseline), summarize_stations(alternative)
    result = []
    for station_id in dict.fromkeys([*a, *b]):
        base = a.get(station_id)
        alt = b.get(station_id)
        result.append(
            StationComparison(
                id=station_id,
                baseline_name=base.name if base else None,
                alternative_name=alt.name if alt else None,
                mean_queue_length=values(
                    base.queue_mean if base else None, alt.queue_mean if alt else None
                ),
                max_queue_length=values(
                    base.queue_max if base else None, alt.queue_max if alt else None
                ),
                utilization_percent=values(
                    base.utilization_percent if base else None,
                    alt.utilization_percent if alt else None,
                ),
            )
        )
    return result


def compare_runs(baseline: SavedResult, alternative: SavedResult) -> Comparison:
    a, b = baseline.result, alternative.result
    base_metrics, alt_metrics = balances(a), balances(b)
    return Comparison(
        baseline=baseline.choice,
        alternative=alternative.choice,
        baseline_seeds=[item.seed for item in a.replications],
        alternative_seeds=[item.seed for item in b.replications],
        baseline_throughput_sd=a.summary.throughput_sd_per_hour,
        alternative_throughput_sd=b.summary.throughput_sd_per_hour,
        metrics=[
            Metric(key=key, **values(base, alt_metrics[key]).model_dump())
            for key, base in base_metrics.items()
        ],
        stations=station_comparisons(a, b),
        uncertainty=throughput_uncertainty(baseline, alternative),
    )
