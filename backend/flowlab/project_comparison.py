from typing import Annotated, Self
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, ConfigDict, model_validator
from sqlalchemy import BigInteger, select, tuple_

from flowlab.auth import CurrentUser, browser_request
from flowlab.comparison import Comparison, RunChoice, SavedResult, compare_runs
from flowlab.contracts import SimulationConfig, SimulationResult
from flowlab.database import Database
from flowlab.persistence_models import Project, Scenario, ScenarioVersion, SimulationRun
from flowlab.projects import RECENT_LIMIT, not_found, required_project, run_scenario_columns

router = APIRouter(
    prefix="/api/projects", tags=["comparisons"], dependencies=[Depends(browser_request)]
)


class CompareRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    baseline_run_id: UUID
    alternative_run_id: UUID

    @model_validator(mode="after")
    def different_runs(self) -> Self:
        if self.baseline_run_id == self.alternative_run_id:
            raise ValueError("Elige dos ejecuciones distintas.")
        return self


class SavedComparison(Comparison):
    baseline_config: SimulationConfig
    alternative_config: SimulationConfig


def project_runs(owner_id: UUID, project_id: UUID):
    config = ScenarioVersion.config
    result = SimulationRun.result
    return (
        select(
            SimulationRun.id,
            Scenario.id.label("scenario_id"),
            SimulationRun.scenario_version_id,
            SimulationRun.created_at,
            SimulationRun.engine_version,
            config["seed"].astext.cast(BigInteger).label("seed"),
            *run_scenario_columns(),
            result["summary"]["throughput_mean_per_hour"].as_float().label("throughput_per_hour"),
        )
        .select_from(SimulationRun)
        .join(ScenarioVersion, ScenarioVersion.id == SimulationRun.scenario_version_id)
        .join(Scenario, Scenario.id == ScenarioVersion.scenario_id)
        .join(Project, Project.id == Scenario.project_id)
        .where(Project.id == project_id, Project.owner_id == owner_id)
    )


@router.get("/{project_id}/runs")
def comparison_choices(
    project_id: UUID,
    db: Database,
    user: CurrentUser,
    before: UUID | None = None,
    run_id: Annotated[list[UUID] | None, Query(max_length=2)] = None,
) -> list[RunChoice]:
    required_project(db, user.id, project_id)
    query = project_runs(user.id, project_id)
    if run_id is not None:
        if before is not None:
            raise HTTPException(status_code=422, detail="Usa un cursor o elige ejecuciones por ID.")
        if len(set(run_id)) != len(run_id):
            raise HTTPException(status_code=422, detail="Elige identificadores distintos.")
        rows = db.execute(query.where(SimulationRun.id.in_(run_id))).mappings().all()
        if len(rows) != len(run_id):
            raise not_found()
        choices = {row.id: RunChoice.model_validate(row) for row in rows}
        return [choices[requested_id] for requested_id in run_id]

    if before is not None:
        cursor = db.execute(
            query.with_only_columns(SimulationRun.created_at, SimulationRun.id).where(
                SimulationRun.id == before
            )
        ).one_or_none()
        if cursor is None:
            raise not_found()
        query = query.where(
            tuple_(SimulationRun.created_at, SimulationRun.id)
            < tuple_(cursor.created_at, cursor.id)
        )
    query = query.order_by(SimulationRun.created_at.desc(), SimulationRun.id.desc())
    return [
        RunChoice.model_validate(row) for row in db.execute(query.limit(RECENT_LIMIT)).mappings()
    ]


@router.post("/{project_id}/comparisons")
def compare_saved_runs(
    project_id: UUID, payload: CompareRequest, db: Database, user: CurrentUser
) -> SavedComparison:
    query = (
        project_runs(user.id, project_id)
        .add_columns(SimulationRun.result, ScenarioVersion.config)
        .where(SimulationRun.id.in_([payload.baseline_run_id, payload.alternative_run_id]))
    )
    rows = db.execute(query).mappings().all()
    if len(rows) != 2:
        raise not_found()

    try:
        runs = {
            row.id: SavedResult(
                RunChoice.model_validate(row), SimulationResult.model_validate(row.result)
            )
            for row in rows
        }
        configs = {row.id: SimulationConfig.model_validate(row.config) for row in rows}
    except ValueError as error:
        raise HTTPException(
            status_code=409, detail="No se pueden comparar estas ejecuciones guardadas."
        ) from error
    comparison = compare_runs(runs[payload.baseline_run_id], runs[payload.alternative_run_id])
    return SavedComparison(
        **comparison.model_dump(),
        baseline_config=configs[payload.baseline_run_id],
        alternative_config=configs[payload.alternative_run_id],
    )
