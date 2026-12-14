import asyncio
import json
from copy import deepcopy

import httpx
import pytest

from flowlab.main import app
from flowlab.request_limits import MAX_BODY_BYTES


def request(method: str, path: str, **kwargs) -> httpx.Response:
    async def send() -> httpx.Response:
        async with httpx.AsyncClient(
            transport=httpx.ASGITransport(app=app), base_url="http://test"
        ) as client:
            return await client.request(method, path, **kwargs)

    return asyncio.run(send())


def test_health_and_simulation_contract(linear_config):
    health = request("GET", "/api/health")
    assert health.status_code == 200
    assert health.json() == {"status": "ok"}

    response = request("POST", "/api/simulations", json=linear_config)
    assert response.status_code == 200
    payload = response.json()
    assert payload["schema_version"] == 1
    assert payload["seed"] == linear_config["seed"]
    assert payload["summary"]["completed_mean"] == 3
    assert payload["replications"][0]["stations"][0] == {
        "id": "intake",
        "name": "Recepción",
        "utilization": 1,
        "mean_queue_length": 0,
        "max_queue_length": 0,
    }


@pytest.mark.parametrize(
    ("capacity", "completed", "pending", "wait"), [(1, 14, 6, 13), (2, 18, 2, 0)]
)
def test_clinic_demo_returns_queue_and_metrics_for_the_same_configuration(
    capacity, completed, pending, wait
):
    response = request("POST", "/api/demos/clinica", json={"capacity": capacity})
    assert response.status_code == 200
    demo = response.json()
    config = {
        "schema_version": 1,
        "horizon_minutes": 120,
        "seed": 42,
        "replications": 1,
        "arrivals": {"interval": {"kind": "constant", "minutes": 6}, "limit": 40},
        "stations": [
            ("recepcion", "Recepción", 2, 4),
            ("consulta", "Consulta", capacity, 8),
            ("alta", "Alta", 1, 3),
        ],
    }
    config["stations"] = [
        {
            "id": key,
            "name": name,
            "capacity": servers,
            "service": {"kind": "constant", "minutes": dt},
        }
        for key, name, servers, dt in config["stations"]
    ]
    assert demo["config"] == config
    assert demo["result"]["summary"]["completed_mean"] == completed
    assert demo["result"]["summary"]["pending_mean"] == pending
    assert demo["result"]["summary"]["mean_wait_minutes"] == wait

    run = request("POST", "/api/simulations", json=config)
    assert run.status_code == 200
    assert demo["result"] == run.json()

    queue = demo["queue"]
    assert queue["station_id"] == "consulta"
    if capacity == 2:
        assert queue["points"] == [{"minute": 0, "waiting": 0}, {"minute": 120, "waiting": 0}]
        return

    # Recepción libera a la entidad i en 4 + 6i. Consulta empieza cada servicio en 4 + 8i.
    # La cola es la diferencia entre llegadas a Consulta y servicios iniciados hasta ese minuto.
    arrivals = range(4, 120, 6)
    starts = range(4, 120, 8)
    expected = [{"minute": 0, "waiting": 0}]
    for minute in sorted(set(arrivals) | set(starts)):
        waiting = sum(time <= minute for time in arrivals) - sum(time <= minute for time in starts)
        if waiting != expected[-1]["waiting"]:
            expected.append({"minute": minute, "waiting": waiting})
    expected.append({"minute": 120, "waiting": 5})
    assert queue["points"] == expected
    assert queue["points"][:3] == [
        {"minute": 0, "waiting": 0},
        {"minute": 10, "waiting": 1},
        {"minute": 12, "waiting": 0},
    ]
    area = sum(
        earlier["waiting"] * (later["minute"] - earlier["minute"])
        for earlier, later in zip(expected, expected[1:], strict=False)
    )
    station = next(
        row for row in demo["result"]["replications"][0]["stations"] if row["id"] == "consulta"
    )
    assert station["mean_queue_length"] == pytest.approx(area / 120)
    assert station["max_queue_length"] == max(point["waiting"] for point in expected)


@pytest.mark.parametrize(
    "payload",
    [
        {},
        {"capacity": True},
        {"capacity": 1.0},
        {"capacity": "2"},
        {"capacity": 0},
        {"capacity": 3},
        {"capacity": 1, "seed": 19},
    ],
)
def test_clinic_demo_accepts_only_an_integer_capacity_of_one_or_two(payload):
    assert request("POST", "/api/demos/clinica", json=payload).status_code == 422


def test_logistics_demo_returns_the_analytical_case_and_its_exact_queue():
    response = request("POST", "/api/demos/logistica")
    assert response.status_code == 200
    demo = response.json()
    config = demo["config"]
    assert (config["horizon_minutes"], config["seed"], config["replications"]) == (30, 42, 1)
    assert config["arrivals"] == {"interval": {"kind": "constant", "minutes": 3}, "limit": 10}
    assert [
        (station["id"], station["name"], station["capacity"], station["service"])
        for station in config["stations"]
    ] == [
        ("log-recepcion", "Recepción", 1, {"kind": "constant", "minutes": 1}),
        ("log-empaque", "Empaque", 1, {"kind": "constant", "minutes": 4}),
        ("log-despacho", "Despacho", 1, {"kind": "constant", "minutes": 1}),
    ]

    replica = demo["result"]["replications"][0]
    assert (replica["admitted"], replica["completed"], replica["pending"]) == (10, 6, 4)
    # The first six departures are 6, 10, 14, 18, 22 and 26. Their waits are 0–5.
    assert replica["mean_wait_minutes"] == 2.5
    assert replica["throughput_per_hour"] == 12

    queue = demo["queue"]
    assert queue["station_id"] == "log-empaque"
    assert queue["points"][:3] == [
        {"minute": 0, "waiting": 0},
        {"minute": 4, "waiting": 1},
        {"minute": 5, "waiting": 0},
    ]
    assert queue["points"][-1] == {"minute": 30, "waiting": 2}
    run = request("POST", "/api/simulations", json=config)
    assert run.status_code == 200
    assert demo["result"] == run.json()


@pytest.mark.parametrize(
    ("field", "value", "error_type"),
    [
        ("schema_version", True, "int_type"),
        ("schema_version", 2, "less_than_equal"),
        ("horizon_minutes", 0, "greater_than_equal"),
        ("horizon_minutes", "8", "float_type"),
        ("seed", -1, "greater_than_equal"),
        ("replications", 33, "less_than_equal"),
        ("stations", [], "too_short"),
    ],
)
def test_strict_field_validation(linear_config, field, value, error_type):
    linear_config[field] = value
    response = request("POST", "/api/simulations", json=linear_config)
    assert response.status_code == 422
    assert response.json()["detail"][0]["type"] == error_type
    assert response.json()["detail"][0]["loc"] == ["body", field]


def test_duplicate_ids_and_event_budget(linear_config):
    expensive = deepcopy(linear_config)
    expensive["arrivals"]["limit"] = 5_000
    expensive["replications"] = 32
    response = request("POST", "/api/simulations", json=expensive)
    assert response.status_code == 422
    assert response.json()["detail"][0]["type"] == "visit_budget_exceeded"

    linear_config["stations"].append(linear_config["stations"][0].copy())
    response = request("POST", "/api/simulations", json=linear_config)
    assert response.status_code == 422
    assert response.json()["detail"][0]["type"] == "duplicate_station_id"


def test_errors_do_not_echo_untrusted_field_names_or_values(linear_config):
    marker = "untrusted-text-marker"
    linear_config[marker] = marker
    linear_config["stations"][0]["service"]["kind"] = marker
    response = request("POST", "/api/simulations", json=linear_config)
    assert response.status_code == 422
    assert marker not in response.text
    assert {error["type"] for error in response.json()["detail"]} == {
        "extra_forbidden",
        "union_tag_invalid",
    }


def test_non_finite_number_and_empty_body_return_validation_error(linear_config):
    linear_config["horizon_minutes"] = float("nan")
    response = request(
        "POST",
        "/api/simulations",
        content=json.dumps(linear_config),
        headers={"Content-Type": "application/json"},
    )
    assert response.status_code == 422
    assert response.json()["detail"][0]["type"] == "finite_number"
    assert request("POST", "/api/simulations").status_code == 422


def test_body_limit_checks_actual_bytes_before_json_parsing(linear_config):
    payload = json.dumps(linear_config).encode().ljust(MAX_BODY_BYTES)
    headers = {"Content-Type": "application/json"}
    assert request("POST", "/api/simulations", content=payload, headers=headers).status_code == 200

    async def chunks():
        yield b"!" * (MAX_BODY_BYTES // 2)
        yield b"!" * (MAX_BODY_BYTES // 2 + 1)

    assert request("POST", "/api/simulations", content=chunks(), headers=headers).status_code == 413


def test_lab_trace_counts_every_station_before_exact_cutoff(linear_config):
    # At t=12 the fourth intake would complete and another arrival would occur.
    # Both are outside [0, 12). Starts: intake 0,3,6,9; review 3,9. One exit at 9.
    linear_config["horizon_minutes"] = 12
    linear_config["stations"][0]["service"]["minutes"] = 3
    linear_config["stations"].append(
        {
            "id": "review",
            "name": "Revisión",
            "capacity": 1,
            "service": {"kind": "constant", "minutes": 6},
        }
    )
    payload = {"config": linear_config, "station_id": "review"}
    trace = request("POST", "/api/laboratory/trace", json=payload)
    assert trace.status_code == 200
    assert trace.json() == {
        "points": [
            {"minute": 0, "waiting": 0},
            {"minute": 6, "waiting": 1},
            {"minute": 12, "waiting": 1},
        ],
        "waiting": 3,
        "in_service": 2,
    }
    run = request("POST", "/api/simulations", json=linear_config).json()["replications"][0]
    assert run["admitted"] == 6
    assert run["completed"] == 1
    assert run["pending"] == trace.json()["waiting"] + trace.json()["in_service"]
    assert run["stations"][1]["mean_queue_length"] == 0.5
    assert run["stations"][1]["utilization"] == 0.75


def test_lab_empty_and_stochastic_replay(linear_config):
    payload = {"config": linear_config, "station_id": "intake"}
    linear_config["arrivals"]["interval"] = None
    empty = request("POST", "/api/laboratory/trace", json=payload)
    assert empty.json() == {
        "points": [{"minute": 0, "waiting": 0}, {"minute": 8, "waiting": 0}],
        "waiting": 0,
        "in_service": 0,
    }
    linear_config["horizon_minutes"] = 480
    linear_config["arrivals"] = {
        "limit": 500,
        "interval": {"kind": "exponential", "mean_minutes": 1},
    }
    linear_config["stations"][0]["capacity"] = 2
    first = request("POST", "/api/laboratory/trace", json=payload)
    assert first.status_code == 200
    assert first.json() == request("POST", "/api/laboratory/trace", json=payload).json()
    run = request("POST", "/api/simulations", json=linear_config).json()["replications"][0]
    assert first.json()["waiting"] + first.json()["in_service"] == run["pending"]
    assert first.json()["waiting"] == first.json()["points"][-1]["waiting"]
    assert (
        max(p["waiting"] for p in first.json()["points"]) == run["stations"][0]["max_queue_length"]
    )


def test_lab_rejects_invalid_request_and_deadline(linear_config, monkeypatch):
    url = "/api/laboratory/trace"
    base = {"config": linear_config, "station_id": "intake"}
    stations = [dict(linear_config["stations"][0], id=f"s{i}") for i in range(3)]
    for patch in [
        {"replications": 2},
        {"horizon_minutes": 481},
        {"arrivals": dict(linear_config["arrivals"], limit=501)},
        {"stations": linear_config["stations"] + stations},
        {"stations": linear_config["stations"] * 2},
    ]:
        body = dict(base, config=dict(linear_config, **patch))
        assert request("POST", url, json=body).status_code == 422
    for payload in [dict(base, station_id="missing"), dict(base, extra=True)]:
        assert request("POST", url, json=payload).status_code == 422
    assert request("POST", url, content=b" " * (MAX_BODY_BYTES + 1)).status_code == 413
    monkeypatch.setattr("flowlab.laboratory.TRACE_TIMEOUT_SECONDS", 0)
    assert request("POST", url, json=base).status_code == 503
