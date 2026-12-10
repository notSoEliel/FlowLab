from uuid import uuid4

import pytest
from test_storage import ORIGIN, client_for
from test_storage import account as account
from test_storage import anyio_backend as anyio_backend
from test_storage import storage as storage
from test_storage import storage_url as storage_url


@pytest.mark.anyio
async def test_decision_card_survives_revision_change_and_reports_removed_source(account):
    async with client_for() as client:
        assert (
            await client.post("/api/auth/register", headers=ORIGIN, json=account)
        ).status_code == 201
        project = await client.post("/api/projects", headers=ORIGIN, json={"name": "Clínica"})
        assert project.status_code == 201
        project_path = f"/api/projects/{project.json()['id']}"
        decisions = f"{project_path}/decisions"
        assert (await client.get(decisions)).json() == {
            "latest_run": None,
            "latest_run_is_current": None,
            "pinned": None,
        }
        pairs = []
        for capacity in (1, 2):
            demo = await client.post("/api/demos/clinica", json={"capacity": capacity})
            config = demo.json()["config"]
            scenario = await client.post(
                f"{project_path}/scenarios",
                headers=ORIGIN,
                json={"name": f"Capacidad {capacity}", "config": config},
            )
            assert scenario.status_code == 201
            scenario_path = f"{project_path}/scenarios/{scenario.json()['id']}"
            run = await client.post(f"{scenario_path}/runs", headers=ORIGIN)
            assert run.status_code == 201
            pairs.append((scenario_path, run.json(), config))
        first, last = pairs
        payload = {
            "title": "Dos ventanillas",
            "conclusion": "Validar con un turno real.",
            "pin": True,
            "baseline_run_id": first[1]["id"],
            "alternative_run_id": last[1]["id"],
        }
        saved = await client.post(decisions, headers=ORIGIN, json=payload)
        assert saved.status_code == 201
        card = saved.json()
        snapshot = (await client.get(decisions)).json()
        assert snapshot["pinned"] == card
        assert snapshot["latest_run"]["id"] == last[1]["id"]
        assert snapshot["latest_run_is_current"] is True

        changed = await client.patch(
            last[0], headers=ORIGIN, json={"config": {**last[2], "horizon_minutes": 60}}
        )
        assert changed.status_code == 200
        snapshot = (await client.get(decisions)).json()
        assert snapshot["pinned"] == card
        assert snapshot["latest_run_is_current"] is False

        second = await client.post(
            decisions, headers=ORIGIN, json={**payload, "title": "Otra ficha", "pin": False}
        )
        assert second.status_code == 201
        fixed = await client.put(f"{decisions}/{second.json()['id']}/pin", headers=ORIGIN)
        assert fixed.status_code == 200 and fixed.json()["pinned"] is True
        assert (await client.get(f"{decisions}/{card['id']}")).json()["pinned"] is False

        async with client_for() as stranger:
            assert (await stranger.get(decisions)).status_code == 401
            other_account = {"email": f"{uuid4()}@example.com", "password": "other-password"}
            assert (
                await stranger.post("/api/auth/register", headers=ORIGIN, json=other_account)
            ).status_code == 201
            assert (await stranger.get(f"{decisions}/{card['id']}")).status_code == 404
            assert (
                await stranger.put(f"{decisions}/{card['id']}/pin", headers=ORIGIN)
            ).status_code == 404
            assert (await stranger.post(decisions, headers=ORIGIN, json=payload)).status_code == 404
            other = await stranger.post(
                "/api/projects", headers=ORIGIN, json={"name": "Otro proyecto"}
            )
            assert other.status_code == 201
            assert (
                await stranger.post(
                    f"/api/projects/{other.json()['id']}/decisions", headers=ORIGIN, json=payload
                )
            ).status_code == 404

        assert (await client.delete(last[0], headers=ORIGIN)).status_code == 204
        missing = (await client.get(f"{decisions}/{card['id']}")).json()
        assert missing["alternative_run_id"] is None
        assert missing["baseline_run_id"] == payload["baseline_run_id"]
        assert missing["conclusion"] == payload["conclusion"]
