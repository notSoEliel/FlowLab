from asyncio import gather
from datetime import UTC, datetime, timedelta
from hashlib import sha256
from json import dumps
from os import getenv
from pathlib import Path
from secrets import token_urlsafe
from uuid import uuid4

import httpx
import pytest
from alembic import command
from alembic.config import Config
from sqlalchemy import delete, select, update

from flowlab import assistant
from flowlab.auth import COOKIE_NAME
from flowlab.database import session_factory
from flowlab.main import app
from flowlab.persistence_models import Account, AccountSession

ORIGIN = {"Origin": "http://testserver"}


@pytest.fixture
def anyio_backend():
    return "asyncio"


def client_for(**kwargs):
    return httpx.AsyncClient(
        transport=httpx.ASGITransport(app=app), base_url="http://testserver", **kwargs
    )


@pytest.fixture(scope="module")
def storage_url():
    url = getenv("FLOWLAB_TEST_DATABASE_URL")
    if not url:
        pytest.skip("Establece FLOWLAB_TEST_DATABASE_URL para probar PostgreSQL.")
    config = Config(str(Path(__file__).resolve().parents[1] / "alembic.ini"))
    with session_factory(url).kw["bind"].begin() as connection:
        config.attributes["connection"] = connection
        command.upgrade(config, "head")
        command.check(config)
    return url


@pytest.fixture
def storage(storage_url, monkeypatch):
    monkeypatch.setenv("FLOWLAB_DATABASE_URL", storage_url)
    monkeypatch.delenv("FLOWLAB_PUBLIC_ORIGIN", raising=False)
    monkeypatch.setenv("FLOWLAB_COOKIE_SECURE", "false")
    return session_factory(storage_url)


@pytest.fixture
def account(storage):
    identity = {"email": f"flowlab-{uuid4().hex}@example.com", "password": token_urlsafe(24)}
    try:
        yield identity
    finally:
        with storage.begin() as db:
            db.execute(delete(Account).where(Account.email == identity["email"]))


@pytest.mark.anyio
async def test_session_storage_revocation_and_expiration(storage, account):
    async with client_for() as client:
        response = await client.post("/api/auth/register", json=account, headers=ORIGIN)
        assert response.status_code == 201
        assert response.headers["cache-control"] == "no-store"
        assert "httponly" in response.headers["set-cookie"].lower()
        assert "samesite=strict" in response.headers["set-cookie"].lower()
        assert "path=/api" in response.headers["set-cookie"].lower()
        first_token = client.cookies[COOKIE_NAME]
        digest = sha256(first_token.encode()).hexdigest()

        with storage.begin() as db:
            values = db.execute(
                select(AccountSession.token_digest, Account.password_hash)
                .join(Account, AccountSession.account_id == Account.id)
                .where(Account.email == account["email"])
            ).one()
            assert values.token_digest == digest
            assert values.password_hash.startswith("$argon2id$")
            assert account["password"] not in values.password_hash

        assert (await client.get("/api/auth/session")).json()["user"]["email"] == account["email"]
        logout = await client.post("/api/auth/logout", headers=ORIGIN)
        assert logout.status_code == 204
        assert "max-age=0" in logout.headers["set-cookie"].lower()
        with storage.begin() as db:
            assert db.get(AccountSession, digest) is None

        assert (
            await client.post("/api/auth/login", headers=ORIGIN, json=account)
        ).status_code == 200
        renewed = client.cookies[COOKIE_NAME]
        assert renewed != first_token
        with storage.begin() as db:
            db.execute(
                update(AccountSession)
                .where(AccountSession.token_digest == sha256(renewed.encode()).hexdigest())
                .values(expires_at=datetime.now(UTC) - timedelta(seconds=1))
            )
        assert (await client.get("/api/auth/session")).json() == {"user": None}
        assert (await client.get("/api/projects")).status_code == 401


@pytest.mark.anyio
async def test_session_and_simulation_remain_separate_without_storage(monkeypatch, linear_config):
    monkeypatch.delenv("FLOWLAB_DATABASE_URL", raising=False)
    async with client_for() as client:
        assert (await client.get("/api/auth/session")).status_code == 503
        assert (await client.post("/api/simulations", json=linear_config)).status_code == 200


@pytest.mark.anyio
async def test_assistant_draft_does_not_simulate_and_rejects_bad_provider_output(
    account, linear_config, monkeypatch
):
    class Provider:
        model = "provider-fixture"
        response = {"config": linear_config, "reason": None}
        calls = []

        async def generate(self, *, operation, data, schema):
            self.calls.append(data)
            return dumps(self.response)

    provider = Provider()
    monkeypatch.setattr(assistant, "configured_provider", lambda: provider)
    draft_path = "/api/assistant/drafts"
    description = {"description": "Describe una recepción de ejemplo."}
    async with client_for() as client:
        assert (await client.post(draft_path, headers=ORIGIN, json=description)).status_code == 401
        assert not provider.calls
        assert (
            await client.post("/api/auth/register", headers=ORIGIN, json=account)
        ).status_code == 201
        bad_origin = {"Origin": "http://other.example"}
        assert (
            await client.post(draft_path, headers=bad_origin, json=description)
        ).status_code == 403
        assert not provider.calls
        outcome = await client.post(draft_path, headers=ORIGIN, json=description)
        assert outcome.status_code == 200
        assert outcome.headers["cache-control"] == "no-store"
        assert outcome.json()["config"] == linear_config
        assert outcome.json()["clarification"] is None
        assert "summary" not in outcome.json()
        assert (await client.get("/api/projects")).json() == []
        provider.response = {"config": None, "reason": "missing_parameters"}
        clarification = await client.post(draft_path, headers=ORIGIN, json=description)
        assert clarification.json()["config"] is None
        assert "horizonte" in clarification.json()["clarification"]
        provider.response = {"config": None, "reason": None, "internal": "provider-only-data"}
        rejection = await client.post(draft_path, headers=ORIGIN, json=description)
        assert rejection.status_code == 502
        assert "provider-only-data" not in rejection.text
        assert (await client.post("/api/simulations", json=linear_config)).status_code == 200


@pytest.mark.anyio
async def test_assistant_uses_only_owned_run_facts(account, linear_config, storage, monkeypatch):
    class Provider:
        model = "provider-fixture"
        response = {"facts": ["throughput", "util_1"], "inference": None, "proposals": []}
        calls = []

        async def generate(self, *, operation, data, schema):
            self.calls.append(data)
            return dumps(self.response)

    provider = Provider()
    monkeypatch.setattr(assistant, "configured_provider", lambda: provider)
    stranger = {"email": f"flowlab-{uuid4().hex}@example.com", "password": token_urlsafe(24)}
    try:
        async with client_for() as owner, client_for() as other:
            for client, identity in [(owner, account), (other, stranger)]:
                assert (
                    await client.post("/api/auth/register", headers=ORIGIN, json=identity)
                ).status_code == 201
            project = await owner.post("/api/projects", headers=ORIGIN, json={"name": "Recepción"})
            base = f"/api/projects/{project.json()['id']}"
            scenario = await owner.post(
                base + "/scenarios", headers=ORIGIN, json={"name": "Base", "config": linear_config}
            )
            run = await owner.post(f"{base}/scenarios/{scenario.json()['id']}/runs", headers=ORIGIN)
            run_id = run.json()["id"]
            path = f"{base}/runs/{run_id}/explanation"
            assert (await other.post(path, headers=ORIGIN)).status_code == 404
            wrong_project = f"/api/projects/{uuid4()}/runs/{run_id}/explanation"
            assert (await owner.post(wrong_project, headers=ORIGIN)).status_code == 404
            assert not provider.calls
            analysis = await owner.post(path, headers=ORIGIN)
            assert analysis.status_code == 200
            assert analysis.json()["observations"] == [
                {
                    "label": "Rendimiento medio",
                    "value": run.json()["summary"]["throughput_mean_per_hour"],
                    "unit": "ent./h",
                },
                {"label": "Utilización de Recepción", "value": 100.0, "unit": "%"},
            ]
            assert "Recepción" not in provider.calls[-1]
            provider.response["facts"] = ["throughput", "private_extra_fact"]
            assert (await owner.post(path, headers=ORIGIN)).status_code == 502
            monkeypatch.setattr(assistant, "configured_provider", lambda: None)
            assert (await owner.post(path, headers=ORIGIN)).status_code == 503
            assert (await owner.post("/api/simulations", json=linear_config)).status_code == 200
    finally:
        with storage.begin() as db:
            db.execute(delete(Account).where(Account.email == stranger["email"]))


@pytest.mark.anyio
async def test_concurrent_scenario_updates_preserve_single_new_revision(account, linear_config):
    async with client_for() as client:
        assert (
            await client.post("/api/auth/register", json=account, headers=ORIGIN)
        ).status_code == 201
        project = await client.post(
            "/api/projects", headers=ORIGIN, json={"name": "Banco de pruebas"}
        )
        assert project.status_code == 201
        scenarios = f"/api/projects/{project.json()['id']}/scenarios"
        created = await client.post(
            scenarios, headers=ORIGIN, json={"name": "Base", "config": linear_config}
        )
        assert created.status_code == 201
        scenario = created.json()
        path = f"{scenarios}/{scenario['id']}"
        headers = {**ORIGIN, "X-FlowLab-Scenario-Version": scenario["scenario_version_id"]}
        token = client.cookies[COOKIE_NAME]

        async def save(capacity):
            config = {
                **linear_config,
                "stations": [{**linear_config["stations"][0], "capacity": capacity}],
            }
            async with client_for(cookies={COOKIE_NAME: token}) as second:
                return await second.patch(path, headers=headers, json={"config": config})

        updates = await gather(save(2), save(3))
        assert sorted(response.status_code for response in updates) == [200, 409]
        committed = next(response.json() for response in updates if response.status_code == 200)
        assert (await client.get(path)).json() == committed


@pytest.mark.anyio
async def test_compare_saved_versions_and_scope_cursor_to_project(account, linear_config):
    async with client_for() as client:
        signup = await client.post("/api/auth/register", json=account, headers=ORIGIN)
        assert signup.status_code == 201
        project = await client.post("/api/projects", json={"name": "Comparación"}, headers=ORIGIN)
        assert project.status_code == 201
        project_url = f"/api/projects/{project.json()['id']}"
        linear_config["seed"] = 2**32 - 1
        scenario = await client.post(
            f"{project_url}/scenarios",
            json={"name": "Escenario", "config": linear_config},
            headers=ORIGIN,
        )
        assert scenario.status_code == 201
        scenario_url = f"{project_url}/scenarios/{scenario.json()['id']}"
        original = await client.post(f"{scenario_url}/runs", headers=ORIGIN)
        assert original.status_code == 201

        linear_config["stations"][0]["service"]["minutes"] = 1
        updated = await client.patch(scenario_url, json={"config": linear_config}, headers=ORIGIN)
        assert updated.status_code == 200
        latest = await client.post(f"{scenario_url}/runs", headers=ORIGIN)
        assert latest.status_code == 201
        first, second = original.json(), latest.json()

        listed = await client.get(f"{project_url}/runs")
        assert listed.status_code == 200
        assert [row["id"] for row in listed.json()] == [second["id"], first["id"]]
        assert all(row["seed"] == 2**32 - 1 for row in listed.json())
        earlier = await client.get(f"{project_url}/runs", params={"before": second["id"]})
        assert earlier.status_code == 200
        assert [row["id"] for row in earlier.json()] == [first["id"]]

        payload = {"baseline_run_id": first["id"], "alternative_run_id": second["id"]}
        compared = await client.post(f"{project_url}/comparisons", json=payload, headers=ORIGIN)
        assert compared.status_code == 200
        body = compared.json()
        assert body["uncertainty"]["reason"] == "few_replications"
        assert body["baseline"]["scenario_version_id"] != body["alternative"]["scenario_version_id"]
        assert body["baseline_config"] == first["config"]
        assert body["alternative_config"] == second["config"]
        assert next(row for row in body["metrics"] if row["key"] == "completed")["delta"] == 1
        payload["alternative_run_id"] = first["id"]
        duplicate = await client.post(f"{project_url}/comparisons", json=payload, headers=ORIGIN)
        assert duplicate.status_code == 422

        other = await client.post("/api/projects", json={"name": "Otro proyecto"}, headers=ORIGIN)
        assert other.status_code == 201
        other_url = f"/api/projects/{other.json()['id']}"
        cursor = await client.get(f"{other_url}/runs", params={"before": first["id"]})
        assert cursor.status_code == 404
        payload["alternative_run_id"] = second["id"]
        wrong_project = await client.post(f"{other_url}/comparisons", json=payload, headers=ORIGIN)
        assert wrong_project.status_code == 404
