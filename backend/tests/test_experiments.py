from threading import Event
from time import perf_counter
from uuid import uuid4

import anyio
import pytest
from test_storage import ORIGIN, client_for
from test_storage import account as account
from test_storage import anyio_backend as anyio_backend
from test_storage import storage as storage
from test_storage import storage_url as storage_url

from flowlab import experiments
from flowlab.simulation import SimulationDeadlineExceeded, check_deadline


@pytest.fixture
async def clinic(account):
    async with client_for() as client:
        assert (
            await client.post("/api/auth/register", headers=ORIGIN, json=account)
        ).status_code == 201
        demo = await client.post("/api/demos/clinica", json={"capacity": 1})
        assert demo.status_code == 200
        project = await client.post("/api/projects", headers=ORIGIN, json={"name": "Clínica"})
        assert project.status_code == 201
        scenarios = f"/api/projects/{project.json()['id']}/scenarios"
        config = demo.json()["config"]
        scenario = await client.post(
            scenarios, headers=ORIGIN, json={"name": "Base", "config": config}
        )
        assert scenario.status_code == 201
        yield client, f"{scenarios}/{scenario.json()['id']}", scenario.json()


@pytest.mark.anyio
async def test_clinic_capacity_prototype_matches_analytical_results():
    async with client_for() as client:
        demo = await client.post("/api/demos/clinica", json={"capacity": 1})
        assert demo.status_code == 200
        config = demo.json()["config"]
        results = []
        for capacity in (1, 2, 3):
            config["stations"][1]["capacity"] = capacity
            started = perf_counter()
            response = await client.post("/api/simulations", json=config)
            elapsed = perf_counter() - started
            assert response.status_code == 200
            summary = response.json()["summary"]
            results.append((summary["completed_mean"], summary["mean_wait_minutes"]))
            print(f"Clinica {capacity}: {elapsed:.6f}s {results[-1]}")
        assert results == [(14, 13), (18, 0), (18, 0)]


@pytest.mark.anyio
async def test_capacity_sweep_uses_authorized_base_and_preserves_history(clinic):
    client, scenario_url, scenario = clinic
    route = f"{scenario_url}/experiments/capacity"
    request = {"station_id": "consulta", "capacities": [3, 1, 2]}
    response = await client.post(route, headers=ORIGIN, json=request)
    assert response.status_code == 200
    result = response.json()
    assert response.headers["cache-control"] == "no-store"
    assert result["scenario_version_id"] == scenario["scenario_version_id"]
    assert result["station_id"] == "consulta"
    assert result["station_name"] == "Consulta"
    assert result["baseline_capacity"] == 1
    variants = result["variants"]
    assert [variant["capacity"] for variant in variants] == [3, 1, 2]
    assert [
        (
            item["result"]["summary"]["completed_mean"],
            item["result"]["summary"]["mean_wait_minutes"],
        )
        for item in variants
    ] == [(18, 0), (14, 13), (18, 0)]
    assert variants[0]["throughput_comparison"]["reason"] == "few_replications"
    assert variants[1]["throughput_comparison"] is None
    assert variants[2]["throughput_comparison"]["reason"] == "few_replications"
    assert [item["result"]["replications"][0]["seed"] for item in variants] == [42, 42, 42]
    assert (await client.get(scenario_url)).json() == scenario
    assert (await client.get(f"{scenario_url}/runs")).json() == []


@pytest.mark.anyio
async def test_capacity_sweep_enforces_ownership_and_validates_before_simulation(
    clinic, monkeypatch
):
    client, scenario_url, scenario = clinic
    route = f"{scenario_url}/experiments/capacity"

    def unexpected(*args, **kwargs):
        pytest.fail("No debe iniciar una simulación con una solicitud inválida.")

    monkeypatch.setattr(experiments, "simulate", unexpected)
    async with client_for() as other:
        request = {"station_id": "consulta", "capacities": [1, 2]}
        assert (await other.post(route, headers=ORIGIN, json=request)).status_code == 401
        credentials = {"email": f"{uuid4()}@example.com", "password": "other-password"}
        assert (
            await other.post("/api/auth/register", headers=ORIGIN, json=credentials)
        ).status_code == 201
        assert (await other.post(route, headers=ORIGIN, json=request)).status_code == 404

    for station_id, capacities in [("ausente", [1, 2]), ("consulta", [2, 3]), ("consulta", [1, 1])]:
        assert (
            await client.post(
                route, headers=ORIGIN, json={"station_id": station_id, "capacities": capacities}
            )
        ).status_code == 422
    config = scenario["config"]
    config["arrivals"]["limit"] = 5_000
    config["replications"] = 3
    assert (
        await client.patch(scenario_url, headers=ORIGIN, json={"config": config})
    ).status_code == 200
    assert (
        await client.post(
            route, headers=ORIGIN, json={"station_id": "consulta", "capacities": [1, 2, 3]}
        )
    ).status_code == 422


@pytest.mark.anyio
async def test_capacity_sweep_at_budget_preserves_stochastic_replication_seeds(clinic):
    client, scenario_url, scenario = clinic
    config = scenario["config"]
    config["horizon_minutes"] = 60
    config["arrivals"] = {"limit": 5_000, "interval": {"kind": "constant", "minutes": 0.001}}
    config["replications"] = 5
    config["stations"] = config["stations"][:2]
    for station in config["stations"]:
        station["service"] = {"kind": "exponential", "mean_minutes": 0.002}
    changed = await client.patch(scenario_url, headers=ORIGIN, json={"config": config})
    assert changed.status_code == 200
    start = perf_counter()
    response = await client.post(
        f"{scenario_url}/experiments/capacity",
        headers=ORIGIN,
        json={"station_id": "consulta", "capacities": [1, 2]},
    )
    print(f"Barrido de 100 000 visitas: {perf_counter() - start:.3f} s")
    assert response.status_code == 200
    data = response.json()
    assert data["scenario_version_id"] == changed.json()["scenario_version_id"]
    variants = data["variants"]
    assert [
        sum(item["completed"] for item in variant["result"]["replications"]) for variant in variants
    ] == [25_000, 25_000]
    assert [item["seed"] for item in variants[0]["result"]["replications"]] == [
        item["seed"] for item in variants[1]["result"]["replications"]
    ]


@pytest.mark.anyio
async def test_capacity_sweep_releases_slot_after_timeout_and_enforces_cooldown(
    clinic, monkeypatch
):
    client, scenario_url, _ = clinic
    route = f"{scenario_url}/experiments/capacity"
    request = {"station_id": "consulta", "capacities": [1, 2]}
    monkeypatch.setattr(experiments, "SWEEP_TIMEOUT_SECONDS", 0)
    response = await client.post(route, headers=ORIGIN, json=request)
    assert response.status_code == 503
    assert not experiments.sweep_slot.locked()
    repeated = await client.post(route, headers=ORIGIN, json=request)
    assert repeated.status_code == 429
    assert int(repeated.headers["Retry-After"]) > 0
    with pytest.raises(SimulationDeadlineExceeded):
        check_deadline(0)


@pytest.mark.anyio
async def test_capacity_sweep_keeps_snapshot_when_scenario_changes(clinic, monkeypatch):
    client, scenario_url, scenario = clinic
    started = Event()
    resume = Event()
    simulate = experiments.simulate

    def pause_once(config, **options):
        if not started.is_set():
            started.set()
            assert resume.wait(timeout=3)
        return simulate(config, **options)

    monkeypatch.setattr(experiments, "simulate", pause_once)

    async def sweep():
        response = await client.post(
            f"{scenario_url}/experiments/capacity",
            headers=ORIGIN,
            json={"station_id": "consulta", "capacities": [1, 2]},
        )
        assert response.status_code == 200
        result = response.json()
        assert result["scenario_version_id"] == scenario["scenario_version_id"]
        assert [item["result"]["horizon_minutes"] for item in result["variants"]] == [120, 120]

    async with anyio.create_task_group() as tasks:
        tasks.start_soon(sweep)
        try:
            assert await anyio.to_thread.run_sync(started.wait, 3)
            config = {**scenario["config"], "horizon_minutes": 60}
            updated = await client.patch(scenario_url, headers=ORIGIN, json={"config": config})
            assert updated.status_code == 200
            assert updated.json()["scenario_version_id"] != scenario["scenario_version_id"]
        finally:
            resume.set()
