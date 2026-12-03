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
