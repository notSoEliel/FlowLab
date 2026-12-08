from datetime import UTC, datetime
from importlib.metadata import version
from typing import Annotated, Any, Self
from uuid import UUID

from fastapi import APIRouter, Depends, Header, HTTPException, Query, Response
from pydantic import (
    BaseModel,
    ConfigDict,
    StringConstraints,
    ValidationError,
    field_validator,
    model_validator,
)
from sqlalchemy import select

from flowlab.auth import CurrentUser, browser_request
from flowlab.contracts import InputModel, QueueTrace, SimulationConfig, SimulationResult, Summary
from flowlab.database import Database
from flowlab.persistence_models import Project, Scenario, ScenarioVersion, SimulationRun
from flowlab.simulation import run_replication, simulate

RECENT_LIMIT = 100
ENGINE_VERSION = f"flowlab-des/1+simpy-{version('simpy')}"
Name = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=100)]
ExpectedVersion = Annotated[UUID | None, Header(alias="X-FlowLab-Scenario-Version")]

router = APIRouter(
    prefix="/api/projects", tags=["projects"], dependencies=[Depends(browser_request)]
)


def validate_text(value: str) -> str:
    value.encode("utf-8")
    if "\0" in value:
        raise ValueError("El texto contiene un carácter no admitido.")
    return value


class ProjectInput(InputModel):
    name: Name

    _name_is_storable = field_validator("name")(validate_text)


class ProjectView(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    name: str
    created_at: datetime
    updated_at: datetime


class ScenarioInput(ProjectInput):
    config: SimulationConfig

    @field_validator("config")
    @classmethod
    def verify_station_text(cls, config: SimulationConfig) -> SimulationConfig:
        for station in config.stations:
            validate_text(station.name)
        return config


class ScenarioPatch(InputModel):
    name: Name | None = None
    config: SimulationConfig | None = None

    @model_validator(mode="after")
    def require_changes(self) -> Self:
        if not self.model_fields_set or any(
            getattr(self, key) is None for key in self.model_fields_set
        ):
            raise ValueError("Indica un nombre o una configuración válidos.")
        if self.name is not None:
            validate_text(self.name)
        if self.config is not None:
            ScenarioInput.verify_station_text(self.config)
        return self


class ScenarioView(ProjectView):
    scenario_version_id: UUID
    config: SimulationConfig


class RunSummary(BaseModel):
    id: UUID
    created_at: datetime
    engine_version: str
    scenario_version_id: UUID
    scenario_name: str
    seed: int
    horizon_minutes: float
    replications: int
    summary: Summary


class RunDetail(RunSummary):
    config: SimulationConfig
    result: SimulationResult


class RunQueue(BaseModel):
    queue: QueueTrace
    replication: int
    seed: int
    horizon_minutes: float


def not_found() -> HTTPException:
    return HTTPException(status_code=404, detail="No se encontró el recurso solicitado.")


def required_project(db: Database, owner_id: UUID, project_id: UUID) -> Project:
    project = db.scalar(
        select(Project).where(Project.id == project_id, Project.owner_id == owner_id)
    )
    if project is None:
        raise not_found()
    return project


def owned_scenario(owner_id: UUID, project_id: UUID, scenario_id: UUID):
    return (
        select(Scenario)
        .join(Project, Scenario.project_id == Project.id)
        .where(Project.owner_id == owner_id, Project.id == project_id, Scenario.id == scenario_id)
    )


def locked_scenario(db: Database, owner_id: UUID, project_id: UUID, scenario_id: UUID) -> Scenario:
    scenario = db.scalar(
        owned_scenario(owner_id, project_id, scenario_id).with_for_update(of=Scenario)
    )
    if scenario is None:
        raise not_found()
    return scenario


def latest_version_id():
    return (
        select(ScenarioVersion.id)
        .where(ScenarioVersion.scenario_id == Scenario.id)
        .order_by(ScenarioVersion.revision.desc())
        .limit(1)
        .correlate(Scenario)
        .scalar_subquery()
    )


def scenario_view(scenario: Scenario, snapshot: ScenarioVersion) -> ScenarioView:
    return ScenarioView(
        id=scenario.id,
        name=scenario.name,
        created_at=scenario.created_at,
        updated_at=scenario.updated_at,
        scenario_version_id=snapshot.id,
        config=SimulationConfig.model_validate(snapshot.config),
    )


def check_version(actual: UUID, expected: UUID | None) -> None:
    if expected is not None and actual != expected:
        raise HTTPException(
            status_code=409,
            detail="El escenario guardado cambió. Vuelve a abrirlo antes de continuar.",
        )


@router.get("")
def list_projects(db: Database, user: CurrentUser) -> list[ProjectView]:
    projects = db.scalars(
        select(Project)
        .where(Project.owner_id == user.id)
        .order_by(Project.updated_at.desc(), Project.id.desc())
        .limit(RECENT_LIMIT)
    )
    return [ProjectView.model_validate(project) for project in projects]


@router.post("", status_code=201)
def create_project(payload: ProjectInput, db: Database, user: CurrentUser) -> ProjectView:
    project = Project(name=payload.name, owner_id=user.id)
    db.add(project)
    db.commit()
    return ProjectView.model_validate(project)


@router.get("/{project_id}")
def get_project(project_id: UUID, db: Database, user: CurrentUser) -> ProjectView:
    return ProjectView.model_validate(required_project(db, user.id, project_id))


@router.patch("/{project_id}")
def update_project(
    project_id: UUID, payload: ProjectInput, db: Database, user: CurrentUser
) -> ProjectView:
    project = required_project(db, user.id, project_id)
    if project.name != payload.name:
        project.name = payload.name
        project.updated_at = datetime.now(UTC)
    db.commit()
    return ProjectView.model_validate(project)


@router.delete("/{project_id}", status_code=204, response_class=Response)
def delete_project(
    project_id: UUID, db: Database, user: CurrentUser, response: Response
) -> Response:
    db.delete(required_project(db, user.id, project_id))
    db.commit()
    response.status_code = 204
    return response


@router.get("/{project_id}/scenarios")
def list_scenarios(project_id: UUID, db: Database, user: CurrentUser) -> list[ScenarioView]:
    required_project(db, user.id, project_id)
    rows = db.execute(
        select(Scenario, ScenarioVersion)
        .join(ScenarioVersion, ScenarioVersion.id == latest_version_id())
        .where(Scenario.project_id == project_id)
        .order_by(Scenario.updated_at.desc(), Scenario.id.desc())
        .limit(RECENT_LIMIT)
    )
    return [scenario_view(scenario, snapshot) for scenario, snapshot in rows]


@router.post("/{project_id}/scenarios", status_code=201)
def create_scenario(
    project_id: UUID, payload: ScenarioInput, db: Database, user: CurrentUser
) -> ScenarioView:
    # Prevent cascade deletion from racing a new child insert.
    owned_project = db.scalar(
        select(Project)
        .where(Project.id == project_id, Project.owner_id == user.id)
        .with_for_update(read=True, key_share=True)
    )
    if owned_project is None:
        raise not_found()
    scenario = Scenario(name=payload.name, project_id=project_id)
    db.add(scenario)
    db.flush()
    snapshot = ScenarioVersion(
        scenario_id=scenario.id, revision=1, config=payload.config.model_dump(mode="json")
    )
    db.add(snapshot)
    db.commit()
    return scenario_view(scenario, snapshot)


@router.get("/{project_id}/scenarios/{scenario_id}")
def get_scenario(
    project_id: UUID, scenario_id: UUID, db: Database, user: CurrentUser
) -> ScenarioView:
    row = db.execute(
        owned_scenario(user.id, project_id, scenario_id)
        .add_columns(ScenarioVersion)
        .join(ScenarioVersion, ScenarioVersion.id == latest_version_id())
    ).one_or_none()
    if row is None:
        raise not_found()
    return scenario_view(row.Scenario, row.ScenarioVersion)


@router.patch("/{project_id}/scenarios/{scenario_id}")
def update_scenario(
    project_id: UUID,
    scenario_id: UUID,
    payload: ScenarioPatch,
    db: Database,
    user: CurrentUser,
    expected_version: ExpectedVersion = None,
) -> ScenarioView:
    scenario = locked_scenario(db, user.id, project_id, scenario_id)
    snapshot = db.scalars(
        select(ScenarioVersion)
        .where(ScenarioVersion.scenario_id == scenario_id)
        .order_by(ScenarioVersion.revision.desc())
        .limit(1)
    ).one()
    check_version(snapshot.id, expected_version)
    if payload.name is not None and payload.name != scenario.name:
        scenario.name = payload.name
        scenario.updated_at = datetime.now(UTC)
    if payload.config is not None:
        config = payload.config.model_dump(mode="json")
        if config != snapshot.config:
            snapshot = ScenarioVersion(
                scenario_id=scenario_id, revision=snapshot.revision + 1, config=config
            )
            db.add(snapshot)
            scenario.updated_at = datetime.now(UTC)
    db.commit()
    return scenario_view(scenario, snapshot)


@router.delete("/{project_id}/scenarios/{scenario_id}", status_code=204, response_class=Response)
def delete_scenario(
    project_id: UUID, scenario_id: UUID, db: Database, user: CurrentUser, response: Response
) -> Response:
    db.delete(locked_scenario(db, user.id, project_id, scenario_id))
    db.commit()
    response.status_code = 204
    return response


def run_scenario_columns():
    config = ScenarioVersion.config
    return (
        Scenario.name.label("scenario_name"),
        config["horizon_minutes"].as_float().label("horizon_minutes"),
        config["replications"].as_integer().label("replications"),
    )


@router.get("/{project_id}/scenarios/{scenario_id}/runs")
def list_runs(
    project_id: UUID, scenario_id: UUID, db: Database, user: CurrentUser
) -> list[RunSummary]:
    if db.scalar(owned_scenario(user.id, project_id, scenario_id)) is None:
        raise not_found()
    rows = db.execute(
        select(
            SimulationRun.id,
            SimulationRun.created_at,
            SimulationRun.engine_version,
            SimulationRun.scenario_version_id,
            *run_scenario_columns(),
            SimulationRun.result["seed"].label("seed"),
            SimulationRun.result["summary"].label("summary"),
        )
        .join(ScenarioVersion, SimulationRun.scenario_version_id == ScenarioVersion.id)
        .join(Scenario, ScenarioVersion.scenario_id == Scenario.id)
        .where(ScenarioVersion.scenario_id == scenario_id)
        .order_by(SimulationRun.created_at.desc(), SimulationRun.id.desc())
        .limit(RECENT_LIMIT)
    ).mappings()
    return [RunSummary.model_validate(row) for row in rows]


def run_detail(
    run: SimulationRun, scenario_name: str, config: SimulationConfig, result: SimulationResult
) -> RunDetail:
    return RunDetail(
        id=run.id,
        created_at=run.created_at,
        engine_version=run.engine_version,
        scenario_version_id=run.scenario_version_id,
        scenario_name=scenario_name,
        seed=result.seed,
        horizon_minutes=config.horizon_minutes,
        replications=config.replications,
        summary=result.summary,
        config=config,
        result=result,
    )


def required_run(
    db: Database, owner_id: UUID, project_id: UUID, scenario_id: UUID, run_id: UUID
) -> tuple[SimulationRun, str, dict[str, Any]]:
    row = db.execute(
        select(SimulationRun, Scenario.name, ScenarioVersion.config)
        .join(ScenarioVersion, ScenarioVersion.id == SimulationRun.scenario_version_id)
        .join(Scenario, Scenario.id == ScenarioVersion.scenario_id)
        .join(Project, Project.id == Scenario.project_id)
        .where(
            Project.owner_id == owner_id,
            Project.id == project_id,
            Scenario.id == scenario_id,
            SimulationRun.id == run_id,
        )
    ).one_or_none()
    if row is None:
        raise not_found()
    return row.SimulationRun, row.name, row.config


@router.get("/{project_id}/scenarios/{scenario_id}/runs/{run_id}")
def get_run(
    project_id: UUID, scenario_id: UUID, run_id: UUID, db: Database, user: CurrentUser
) -> RunDetail:
    run, scenario_name, snapshot = required_run(db, user.id, project_id, scenario_id, run_id)
    return run_detail(
        run,
        scenario_name,
        SimulationConfig.model_validate(snapshot),
        SimulationResult.model_validate(run.result),
    )


def unreproducible_run() -> HTTPException:
    return HTTPException(
        status_code=409, detail="La réplica guardada no se pudo reproducir con exactitud."
    )


@router.get("/{project_id}/scenarios/{scenario_id}/runs/{run_id}/queue")
def get_run_queue(
    project_id: UUID,
    scenario_id: UUID,
    run_id: UUID,
    station_id: Annotated[str, Query(min_length=1, max_length=64)],
    replication: Annotated[int, Query(ge=1, le=32)],
    db: Database,
    user: CurrentUser,
    response: Response,
) -> RunQueue:
    run, _, snapshot = required_run(db, user.id, project_id, scenario_id, run_id)
    engine, stored_result = run.engine_version, run.result
    # The snapshot and result are immutable JSON. Release the connection before replaying.
    db.rollback()

    if engine != ENGINE_VERSION:
        raise HTTPException(
            status_code=409, detail="La ejecución corresponde a otra versión del motor."
        )
    try:
        config = SimulationConfig.model_validate(snapshot)
        result = SimulationResult.model_validate(stored_result)
    except ValidationError as error:
        raise unreproducible_run() from error

    if (
        result.horizon_minutes != config.horizon_minutes
        or result.seed != config.seed
        or len(result.replications) != config.replications
    ):
        raise unreproducible_run()
    if replication > config.replications:
        raise HTTPException(status_code=422, detail="La réplica no existe en la ejecución.")
    if not any(station.id == station_id for station in config.stations):
        raise HTTPException(status_code=422, detail="La estación no existe en la ejecución.")

    saved = result.replications[replication - 1]
    queue = QueueTrace(station_id=station_id)
    if run_replication(config, saved.seed, queue=queue) != saved:
        raise unreproducible_run()

    response.headers["Cache-Control"] = "no-store"
    return RunQueue(
        queue=queue,
        replication=replication,
        seed=saved.seed,
        horizon_minutes=config.horizon_minutes,
    )


@router.post("/{project_id}/scenarios/{scenario_id}/runs", status_code=201)
def create_run(
    project_id: UUID,
    scenario_id: UUID,
    db: Database,
    user: CurrentUser,
    expected_version: ExpectedVersion = None,
) -> RunDetail:
    row = db.execute(
        owned_scenario(user.id, project_id, scenario_id)
        .with_only_columns(ScenarioVersion.id, ScenarioVersion.config)
        .join(ScenarioVersion, ScenarioVersion.id == latest_version_id())
    ).one_or_none()
    if row is None:
        raise not_found()
    check_version(row.id, expected_version)
    config = SimulationConfig.model_validate(row.config)
    db.rollback()

    # Simulate the captured snapshot without holding a connection or row lock.
    result = simulate(config)

    scenario = locked_scenario(db, user.id, project_id, scenario_id)
    run = SimulationRun(
        scenario_version_id=row.id,
        engine_version=ENGINE_VERSION,
        result=result.model_dump(mode="json"),
    )
    db.add(run)
    db.commit()
    return run_detail(run, scenario.name, config, result)
