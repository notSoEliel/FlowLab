import pytest


@pytest.fixture
def linear_config() -> dict:
    return {
        "schema_version": 1,
        "horizon_minutes": 8,
        "seed": 42,
        "replications": 1,
        "arrivals": {"interval": {"kind": "constant", "minutes": 2}, "limit": 20},
        "stations": [
            {
                "id": "intake",
                "name": "Recepción",
                "capacity": 1,
                "service": {"kind": "constant", "minutes": 2},
            },
        ],
    }
