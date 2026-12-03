from datetime import UTC, datetime
from statistics import mean, stdev
from uuid import uuid4

import pytest

from flowlab.comparison import RunChoice, SavedResult, compare_runs
from flowlab.contracts import ReplicationResult, SimulationResult, StationResult, Summary


def saved(seeds, rates, horizon=60.0, engine="v1", waits=None, station="recepcion"):
    waits = waits if waits is not None else [1.0] * len(seeds)
    rows = [
        ReplicationResult(
            seed=seed,
            admitted=10,
            completed=index + 1 if wait is not None else 0,
            pending=9 - index if wait is not None else 10,
            throughput_per_hour=rate,
            mean_wait_minutes=wait,
            mean_time_in_system_minutes=wait + 4 if wait is not None else None,
            stations=[
                StationResult(
                    id=station,
                    name=station.title(),
                    utilization=0.5,
                    mean_queue_length=1,
                    max_queue_length=index,
                )
            ],
        )
        for index, (seed, rate, wait) in enumerate(zip(seeds, rates, waits, strict=True))
    ]
    total = sum(row.completed for row in rows)
    pooled_wait = (
        sum(
            row.completed * row.mean_wait_minutes
            for row in rows
            if row.mean_wait_minutes is not None
        )
        / total
        if total
        else None
    )
    result = SimulationResult(
        seed=seeds[0],
        horizon_minutes=horizon,
        replications=rows,
        summary=Summary(
            throughput_mean_per_hour=mean(rates),
            throughput_sd_per_hour=stdev(rates) if len(rates) > 1 else None,
            completed_mean=mean(row.completed for row in rows),
            pending_mean=mean(row.pending for row in rows),
            mean_wait_minutes=pooled_wait,
            mean_time_in_system_minutes=pooled_wait + 4 if pooled_wait is not None else None,
        ),
    )
    choice = RunChoice(
        id=uuid4(),
        scenario_id=uuid4(),
        scenario_version_id=uuid4(),
        created_at=datetime.now(UTC),
        scenario_name="Escenario",
        engine_version=engine,
        seed=seeds[0],
        horizon_minutes=horizon,
        replications=len(seeds),
        throughput_per_hour=mean(rates),
    )
    return SavedResult(choice, result)


def test_paired_interval_matches_a_known_answer_with_reversed_seed_order():
    baseline = saved([1, 2, 3, 4, 5], [10, 20, 30, 40, 50])
    alternative = saved([5, 4, 3, 2, 1], [58, 46, 34, 22, 10])
    result = compare_runs(baseline, alternative)
    assert result.metrics[0].delta == 4
    assert result.uncertainty.method == "paired_t"
    assert result.uncertainty.confidence_level == 0.95
    assert result.uncertainty.lower == pytest.approx(0.0735137, abs=1e-6)
    assert result.uncertainty.upper == pytest.approx(7.9264863, abs=1e-6)


def test_welch_interval_with_different_sample_sizes():
    baseline = saved([1, 2, 3, 4, 5], [2, 4, 6, 8, 10])
    alternative = saved([6, 7, 8, 9, 10, 11], [4, 6, 8, 10, 12, 14])
    interval = compare_runs(baseline, alternative).uncertainty
    assert interval.method == "welch_t"
    assert (interval.lower + interval.upper) / 2 == pytest.approx(3)
    assert interval.lower == pytest.approx(-1.710, abs=0.005)
    assert interval.upper == pytest.approx(7.710, abs=0.005)


def test_welch_interval_with_one_constant_sample():
    baseline = saved([1, 2, 3, 4, 5], [1, 1, 1, 1, 1])
    alternative = saved([6, 7, 8, 9, 10], [1, 2, 3, 4, 5])
    interval = compare_runs(baseline, alternative).uncertainty
    assert interval.method == "welch_t"
    assert interval.lower == pytest.approx(0.0367568, abs=1e-6)
    assert interval.upper == pytest.approx(3.9632432, abs=1e-6)


def test_empty_saved_sample_is_rejected_before_aggregation():
    run = saved([1], [1])
    with pytest.raises(ValueError, match="metadatos inconsistentes"):
        SavedResult(
            run.choice.model_copy(update={"replications": 0}),
            run.result.model_copy(update={"replications": []}),
        )


@pytest.mark.parametrize(
    ("seeds", "rates", "horizon", "engine", "reason"),
    [
        ([5, 6, 7, 8, 9], [10, 20, 30, 40, 50], 60.0, "v1", "overlapping_seeds"),
        ([1, 2, 3, 4, 5], [10, 20, 30, 40, 50], 60.0, "v1", "zero_variability"),
        ([1, 2, 3, 4, 5], [10, 20, 30, 40, 50], 90.0, "v1", "different_horizon"),
        ([1, 2, 3, 4, 5], [10, 20, 30, 40, 50], 60.0, "v2", "different_engine"),
        ([6], [10], 60.0, "v1", "few_replications"),
    ],
)
def test_descriptive_modes_suppress_interval(seeds, rates, horizon, engine, reason):
    baseline = saved([1, 2, 3, 4, 5], [10, 20, 30, 40, 50])
    result = compare_runs(baseline, saved(seeds, rates, horizon, engine))
    assert result.uncertainty.method == "descriptive"
    assert result.uncertainty.reason == reason
    assert result.uncertainty.lower is None
    assert result.uncertainty.upper is None


def test_completion_conditioned_times_and_unmatched_stations():
    result = compare_runs(
        saved([1, 2], [10, 20], waits=[6, 0]),
        saved([3], [0], waits=[None], station="salida"),
    )
    metrics = {entry.key: entry for entry in result.metrics}
    assert metrics["mean_wait_minutes"].baseline == 2
    assert metrics["mean_wait_minutes"].alternative is None
    assert metrics["mean_wait_minutes"].delta is None
    first, second = result.stations
    assert first.baseline_name == "Recepcion" and first.alternative_name is None
    assert first.utilization_percent.baseline == 50 and first.utilization_percent.delta is None
    assert second.baseline_name is None and second.alternative_name == "Salida"
