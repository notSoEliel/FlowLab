from asyncio import gather
from datetime import UTC, datetime, timedelta
from hashlib import sha256
from json import dumps, loads
from os import getenv
from pathlib import Path
from secrets import token_urlsafe
from uuid import UUID, uuid4

import httpx
import pytest
from alembic import command
from alembic.config import Config
from sqlalchemy import delete, select, update

from flowlab import assistant, projects
from flowlab.auth import COOKIE_NAME
from flowlab.database import session_factory
from flowlab.main import app
from flowlab.persistence_models import Account, AccountSession, SimulationRun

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
            scenario_url = f"{base}/scenarios/{scenario.json()['id']}"
            run = await owner.post(f"{scenario_url}/runs", headers=ORIGIN)
            run_id = run.json()["id"]
            path = f"{base}/runs/{run_id}/explanation"
            assert (await other.post(path, headers=ORIGIN)).status_code == 404
            wrong_project = f"/api/projects/{uuid4()}/runs/{run_id}/explanation"
            assert (await owner.post(wrong_project, headers=ORIGIN)).status_code == 404
            assert not provider.calls
            updated = await owner.patch(
                scenario_url,
                headers=ORIGIN,
                json={
                    "config": {
                        **linear_config,
                        "stations": [
                            {
                                **linear_config["stations"][0],
                                "id": "entrada-actual",
                                "name": "Entrada actual",
                            }
                        ],
                    }
                },
            )
            assert updated.status_code == 200
            assert updated.json()["scenario_version_id"] != run.json()["scenario_version_id"]
            analysis = await owner.post(path, headers=ORIGIN)
            assert analysis.status_code == 200
            assert analysis.json()["observations"] == [
                {
                    "label": "Rendimiento medio",
                    "value": run.json()["summary"]["throughput_mean_per_hour"],
                    "unit": "ent./h",
                    "reference": {"metric": "throughput", "station_id": None},
                },
                {
                    "label": "Utilización de Recepción",
                    "value": 100.0,
                    "unit": "%",
                    "reference": {"metric": "utilization", "station_id": "intake"},
                },
            ]
            assert "Recepción" not in provider.calls[-1]
            assert "intake" not in provider.calls[-1]
            assert loads(provider.calls[-1])["facts"]["util_1"] == {"value": 100.0, "unit": "%"}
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


@pytest.fixture
async def clinic_history(account):
    async with client_for() as client:
        assert (
            await client.post("/api/auth/register", json=account, headers=ORIGIN)
        ).status_code == 201
        demo = await client.post("/api/demos/clinica", json={"capacity": 1})
        assert demo.status_code == 200
        config = {**demo.json()["config"], "replications": 2}
        project = await client.post("/api/projects", json={"name": "Clínica"}, headers=ORIGIN)
        assert project.status_code == 201
        scenarios = f"/api/projects/{project.json()['id']}/scenarios"
        created = await client.post(
            scenarios, json={"name": "Base", "config": config}, headers=ORIGIN
        )
        assert created.status_code == 201
        scenario_url = f"{scenarios}/{created.json()['id']}"
        original = await client.post(f"{scenario_url}/runs", headers=ORIGIN)
        assert original.status_code == 201
        yield client, scenario_url, original.json(), demo.json()["queue"]


@pytest.mark.anyio
async def test_scenario_run_summaries_keep_their_historical_horizon_and_replications(
    clinic_history,
):
    client, scenario_url, original, _ = clinic_history
    runs_url = f"{scenario_url}/runs"
    revised = await client.patch(
        scenario_url,
        json={
            "name": "Consulta revisada",
            "config": {**original["config"], "horizon_minutes": 60, "replications": 3},
        },
        headers=ORIGIN,
    )
    assert revised.status_code == 200
    alternative = await client.post(runs_url, headers=ORIGIN)
    assert alternative.status_code == 201
    assert alternative.json()["scenario_name"] == "Consulta revisada"
    assert alternative.json()["horizon_minutes"] == 60
    assert alternative.json()["replications"] == 3

    previous = await client.get(f"{runs_url}/{original['id']}")
    assert previous.status_code == 200
    assert previous.json() == {**original, "scenario_name": "Consulta revisada"}

    history = await client.get(runs_url)
    assert history.status_code == 200
    expected = [alternative.json(), previous.json()]
    assert history.json() == [
        {key: value for key, value in run.items() if key not in {"config", "result"}}
        for run in expected
    ]
    assert [(run["horizon_minutes"], run["replications"]) for run in history.json()] == [
        (60, 3),
        (120, 2),
    ]


@pytest.mark.anyio
async def test_lookup_run_ids_preserves_ordinary_pagination_and_scopes_every_result(
    clinic_history,
    storage,
):
    client, scenario_url, original, _ = clinic_history
    project_url = scenario_url.rsplit("/scenarios/", 1)[0]
    runs_url = f"{project_url}/runs"
    # Put a full page of later runs above a real saved snapshot without rerunning the fixture.
    original_date = datetime.fromisoformat(original["created_at"])
    with storage.begin() as db:
        db.add_all(
            [
                SimulationRun(
                    scenario_version_id=UUID(original["scenario_version_id"]),
                    engine_version=original["engine_version"],
                    result=original["result"],
                    created_at=original_date + timedelta(seconds=index),
                )
                for index in range(1, 101)
            ]
        )

    first_page = await client.get(runs_url)
    assert first_page.status_code == 200
    page = first_page.json()
    assert len(page) == 100
    old_id = original["id"]
    assert old_id not in {run["id"] for run in page}
    newest_id = page[0]["id"]

    ids = [("run_id", old_id), ("run_id", newest_id)]
    direct = await client.get(runs_url, params=ids)
    assert direct.status_code == 200
    assert direct.headers["cache-control"] == "no-store"
    assert [run["id"] for run in direct.json()] == [old_id, newest_id]
    assert direct.json()[0]["horizon_minutes"] == 120
    assert direct.json()[0]["replications"] == 2
    assert direct.json()[1] == page[0]
    single = await client.get(runs_url, params={"run_id": old_id})
    assert single.status_code == 200
    assert single.json() == [direct.json()[0]]

    assert (await client.get(runs_url)).json() == page
    older = await client.get(runs_url, params={"before": page[-1]["id"]})
    assert older.status_code == 200
    assert older.json() == [direct.json()[0]]

    for params in (
        [("run_id", old_id), ("run_id", old_id)],
        [*ids, ("run_id", page[1]["id"])],
        [("run_id", old_id), ("before", newest_id)],
        [("run_id", "inválido")],
    ):
        assert (await client.get(runs_url, params=params)).status_code == 422
    missing = await client.get(runs_url, params=[("run_id", old_id), ("run_id", str(uuid4()))])
    assert missing.status_code == 404

    other_project = await client.post(
        "/api/projects", json={"name": "Otro proyecto"}, headers=ORIGIN
    )
    assert other_project.status_code == 201
    wrong_url = f"/api/projects/{other_project.json()['id']}/runs"
    wrong_project = await client.get(wrong_url, params=ids)
    assert wrong_project.status_code == 404
    assert wrong_project.json() == missing.json()

    async with client_for() as visitor:
        assert (await visitor.get(runs_url, params=ids)).status_code == 401
        stranger = {"email": f"flowlab-{uuid4().hex}@example.com", "password": token_urlsafe(24)}
        try:
            invited = await visitor.post("/api/auth/register", json=stranger, headers=ORIGIN)
            assert invited.status_code == 201
            wrong_owner = await visitor.get(runs_url, params=ids)
            assert wrong_owner.status_code == 404
            assert wrong_owner.json() == missing.json()
        finally:
            with storage.begin() as db:
                db.execute(delete(Account).where(Account.email == stranger["email"]))


@pytest.mark.anyio
async def test_saved_replica_queue_uses_historical_configuration_and_selected_station(
    clinic_history,
    storage,
    monkeypatch,
):
    client, scenario_url, original, expected_queue = clinic_history
    run_url = f"{scenario_url}/runs/{original['id']}"
    params = {"station_id": "consulta", "replication": 2}
    saved_replica = original["result"]["replications"][1]
    assert saved_replica["completed"] == 14
    assert saved_replica["seed"] != original["seed"]

    simulate = projects.run_replication
    replay_seeds = []

    def record_replay(config, seed, *, queue):
        assert storage.kw["bind"].pool.checkedout() == 0
        replay_seeds.append(seed)
        return simulate(config, seed, queue=queue)

    monkeypatch.setattr(projects, "run_replication", record_replay)
    observed = await client.get(f"{run_url}/queue", params=params)
    assert observed.status_code == 200
    assert observed.headers["cache-control"] == "no-store"
    assert observed.json() == {
        "queue": expected_queue,
        "replication": 2,
        "seed": saved_replica["seed"],
        "horizon_minutes": 120,
    }
    assert replay_seeds == [saved_replica["seed"]]
    assert expected_queue["points"][:2] == [
        {"minute": 0, "waiting": 0},
        {"minute": 10, "waiting": 1},
    ]

    reception = await client.get(f"{run_url}/queue", params={**params, "station_id": "recepcion"})
    assert reception.status_code == 200
    empty = [{"minute": 0, "waiting": 0}, {"minute": 120, "waiting": 0}]
    assert reception.json()["queue"] == {"station_id": "recepcion", "points": empty}

    config = {
        **original["config"],
        "stations": [
            {**station, "capacity": 2} if station["id"] == "consulta" else station
            for station in original["config"]["stations"]
        ],
    }
    revised = await client.patch(scenario_url, json={"config": config}, headers=ORIGIN)
    assert revised.status_code == 200
    assert revised.json()["scenario_version_id"] != original["scenario_version_id"]
    assert (await client.get(f"{run_url}/queue", params=params)).json() == observed.json()
    assert (await client.get(run_url)).json() == original

    latest = await client.post(f"{scenario_url}/runs", headers=ORIGIN)
    assert latest.status_code == 201
    assert latest.json()["summary"]["completed_mean"] == 18
    selection = await client.get(f"{scenario_url}/runs/{latest.json()['id']}/queue", params=params)
    assert selection.status_code == 200
    assert selection.json()["queue"] == {"station_id": "consulta", "points": empty}


@pytest.mark.anyio
async def test_saved_replica_queue_rejects_wrong_owner_path_and_selection(clinic_history, storage):
    client, scenario_url, original, _ = clinic_history
    route = f"{scenario_url}/runs/{original['id']}/queue"
    params = {"station_id": "consulta", "replication": 1}
    async with client_for() as visitor:
        assert (await visitor.get(route, params=params)).status_code == 401
        identity = {"email": f"flowlab-{uuid4().hex}@example.com", "password": token_urlsafe(24)}
        try:
            signup = await visitor.post("/api/auth/register", json=identity, headers=ORIGIN)
            assert signup.status_code == 201
            assert (await visitor.get(route, params=params)).status_code == 404
        finally:
            with storage.begin() as db:
                db.execute(delete(Account).where(Account.email == identity["email"]))

    other_scenario = f"{scenario_url.rsplit('/', 1)[0]}/{uuid4()}/runs/{original['id']}/queue"
    assert (await client.get(other_scenario, params=params)).status_code == 404

    for changed in (
        {"station_id": "ausente"},
        {"station_id": ""},
        {"replication": 0},
        {"replication": 3},
        {"replication": "1.5"},
        {"replication": "primera"},
    ):
        assert (await client.get(route, params={**params, **changed})).status_code == 422
    assert (await client.get(route, params={"station_id": "consulta"})).status_code == 422


@pytest.mark.anyio
async def test_saved_replica_queue_rejects_incompatible_engine_or_reconstructed_metrics(
    clinic_history, storage
):
    client, scenario_url, original, _ = clinic_history
    route = f"{scenario_url}/runs/{original['id']}/queue"
    params = {"station_id": "consulta", "replication": 1}
    change_run = update(SimulationRun).where(SimulationRun.id == UUID(original["id"]))
    with storage.begin() as db:
        db.execute(change_run.values(engine_version="version-anterior"))
    assert (await client.get(route, params=params)).status_code == 409

    corrupt = original["result"]
    corrupt["replications"][0]["mean_wait_minutes"] = 999
    with storage.begin() as db:
        db.execute(change_run.values(engine_version=original["engine_version"], result=corrupt))
    assert (await client.get(route, params=params)).status_code == 409
    assert (await client.get(route, params={**params, "replication": 2})).status_code == 200
