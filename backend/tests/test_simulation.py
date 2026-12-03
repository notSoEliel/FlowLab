from copy import deepcopy
from statistics import mean, stdev

import pytest

from flowlab.contracts import SimulationConfig
from flowlab.simulation import simulate


def test_horizon_excludes_arrivals_and_completions_at_its_boundary(linear_config):
    simulation = simulate(SimulationConfig.model_validate(linear_config))
    result = simulation.replications[0]

    assert (result.admitted, result.completed, result.pending) == (4, 3, 1)
    assert result.throughput_per_hour == 3 * 60 / 8
    assert result.mean_wait_minutes == 0
    assert result.mean_time_in_system_minutes == 2
    assert result.stations[0].mean_queue_length == 0
    assert result.stations[0].max_queue_length == 0
    assert result.stations[0].utilization == 1
    assert simulation.summary.throughput_sd_per_hour is None


@pytest.mark.parametrize(("horizon", "admitted"), [(0.8, 8), (1.0, 10)])
def test_decimal_events_equal_to_horizon_are_excluded(linear_config, horizon, admitted):
    linear_config["horizon_minutes"] = horizon
    linear_config["arrivals"]["interval"]["minutes"] = 0.1
    linear_config["stations"][0]["service"]["minutes"] = 0.1
    result = simulate(SimulationConfig.model_validate(linear_config)).replications[0]

    assert (result.admitted, result.completed, result.pending) == (admitted, admitted - 1, 1)
    assert result.mean_wait_minutes == 0
    assert result.mean_time_in_system_minutes == 0.1
    assert result.stations[0].utilization == 1


def test_two_stations_are_processed_in_series(linear_config):
    linear_config["arrivals"] = {"interval": {"kind": "constant", "minutes": 4}, "limit": 3}
    linear_config["horizon_minutes"] = 12
    linear_config["stations"].append(
        {
            "id": "dispatch",
            "name": "Despacho",
            "capacity": 1,
            "service": {"kind": "constant", "minutes": 1},
        }
    )
    result = simulate(SimulationConfig.model_validate(linear_config)).replications[0]

    assert (result.admitted, result.completed, result.pending) == (3, 3, 0)
    assert result.mean_time_in_system_minutes == 3
    assert [station.id for station in result.stations] == ["intake", "dispatch"]
    assert [station.utilization for station in result.stations] == [0.5, 0.25]


def test_saturated_queue_accounts_for_censored_entities(linear_config):
    linear_config["arrivals"] = {"interval": {"kind": "constant", "minutes": 1}, "limit": 4}
    linear_config["horizon_minutes"] = 7
    linear_config["stations"][0]["service"]["minutes"] = 3
    result = simulate(SimulationConfig.model_validate(linear_config)).replications[0]

    assert (result.admitted, result.completed, result.pending) == (4, 2, 2)
    assert result.mean_wait_minutes == 1
    assert result.mean_time_in_system_minutes == 4
    assert result.stations[0].mean_queue_length == pytest.approx(10 / 7)
    assert result.stations[0].max_queue_length == 2
    assert result.stations[0].utilization == 1


def test_parallel_servers_contribute_to_capacity_and_queue_separately(linear_config):
    linear_config["arrivals"] = {"interval": {"kind": "constant", "minutes": 1}, "limit": 5}
    linear_config["horizon_minutes"] = 6
    linear_config["stations"][0]["service"]["minutes"] = 3
    linear_config["stations"][0]["capacity"] = 2
    result = simulate(SimulationConfig.model_validate(linear_config)).replications[0]

    assert (result.admitted, result.completed, result.pending) == (5, 2, 3)
    assert result.mean_wait_minutes == 0
    assert result.stations[0].mean_queue_length == pytest.approx(4 / 6)
    assert result.stations[0].max_queue_length == 1
    assert result.stations[0].utilization == pytest.approx(11 / 12)


@pytest.mark.parametrize("arrivals_disabled", [True, False])
def test_empty_observation_uses_null_for_metrics_requiring_completed_entities(
    linear_config, arrivals_disabled
):
    if arrivals_disabled:
        linear_config["arrivals"]["interval"] = None
    else:
        linear_config["arrivals"]["limit"] = 0
    result = simulate(SimulationConfig.model_validate(linear_config))

    assert result.summary.mean_wait_minutes is None
    assert result.summary.mean_time_in_system_minutes is None
    replication = result.replications[0]
    assert (replication.admitted, replication.completed, replication.pending) == (0, 0, 0)
    assert replication.throughput_per_hour == 0
    assert replication.stations[0].utilization == 0
    assert replication.stations[0].mean_queue_length == 0


def test_replay_and_replication_metrics(linear_config):
    linear_config["seed"] = 2**32 - 1
    linear_config["horizon_minutes"] = 60
    linear_config["replications"] = 6
    linear_config["arrivals"] = {
        "interval": {"kind": "exponential", "mean_minutes": 2},
        "limit": 100,
    }
    linear_config["stations"][0]["service"] = {"kind": "exponential", "mean_minutes": 2}
    config = SimulationConfig.model_validate(linear_config)
    result = simulate(config)

    assert result == simulate(config)
    assert len({replication.seed for replication in result.replications}) == 6
    assert result.replications[0].seed == config.seed
    assert result.summary.throughput_sd_per_hour == pytest.approx(
        stdev(replication.throughput_per_hour for replication in result.replications)
    )
    completed = sum(replication.completed for replication in result.replications)
    assert result.summary.mean_wait_minutes == pytest.approx(
        sum(
            (replication.mean_wait_minutes or 0) * replication.completed
            for replication in result.replications
        )
        / completed
    )
    for replication in result.replications:
        replay = deepcopy(linear_config)
        replay.update(seed=replication.seed, replications=1)
        assert simulate(SimulationConfig.model_validate(replay)).replications == [replication]
        assert replication.admitted == replication.completed + replication.pending
        assert replication.mean_wait_minutes >= 0
        assert replication.mean_time_in_system_minutes >= replication.mean_wait_minutes
        assert 0 <= replication.stations[0].utilization <= 1
        assert (
            0
            <= replication.stations[0].mean_queue_length
            <= replication.stations[0].max_queue_length
        )


def test_stable_mm1_long_horizon_is_consistent_with_steady_state(linear_config):
    linear_config["horizon_minutes"] = 1_000
    linear_config["replications"] = 20
    linear_config["arrivals"] = {
        "interval": {"kind": "exponential", "mean_minutes": 4},
        "limit": 1_000,
    }
    linear_config["stations"][0]["service"] = {"kind": "exponential", "mean_minutes": 2}
    result = simulate(SimulationConfig.model_validate(linear_config))

    # Fixed seeds and broad tolerances account for the initially empty, finite observation window.
    assert result.summary.throughput_mean_per_hour == pytest.approx(15, abs=1.2)
    assert result.summary.mean_wait_minutes == pytest.approx(2, abs=0.55)
    assert result.summary.mean_time_in_system_minutes == pytest.approx(4, abs=0.65)
    assert mean(
        replication.stations[0].utilization for replication in result.replications
    ) == pytest.approx(0.5, abs=0.05)
