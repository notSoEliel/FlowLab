from datetime import datetime
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, ConfigDict, StringConstraints, field_validator
from sqlalchemy import select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import aliased

from flowlab.auth import CurrentUser, browser_request
from flowlab.comparison import RunChoice
from flowlab.database import Database
from flowlab.persistence_models import (
    DecisionCard,
    Project,
    Scenario,
    ScenarioVersion,
    SimulationRun,
)
from flowlab.project_comparison import CompareRequest, project_runs
from flowlab.projects import Name, not_found, required_project, validate_text

router = APIRouter(
    prefix="/api/projects", tags=["decisions"], dependencies=[Depends(browser_request)]
)


class CreateDecision(CompareRequest):
    title: Name
    conclusion: Annotated[str, StringConstraints(strip_whitespace=True, max_length=600)] | None = (
        None
    )
    pin: bool = False

    @field_validator("title", "conclusion")
    @classmethod
    def storable(cls, value: str | None) -> str | None:
        return validate_text(value) if value is not None else None


class DecisionView(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    title: str
    conclusion: str | None
    pinned: bool
    created_at: datetime
    baseline_run_id: UUID | None
    alternative_run_id: UUID | None


class ProjectDecisionSummary(BaseModel):
    latest_run: RunChoice | None
    latest_run_is_current: bool | None
    pinned: DecisionView | None


def owned_project_for_write(db: Database, user: CurrentUser, project_id: UUID) -> None:
    locked = db.scalar(
        select(Project.id)
        .where(Project.id == project_id, Project.owner_id == user.id)
        .with_for_update()
    )
    if locked is None:
        raise not_found()


def clear_pin(db: Database, project_id: UUID) -> None:
    db.execute(
        update(DecisionCard)
        .where(DecisionCard.project_id == project_id, DecisionCard.pinned)
        .values(pinned=False)
    )


@router.get("/{project_id}/decisions")
def project_summary(project_id: UUID, db: Database, user: CurrentUser) -> ProjectDecisionSummary:
    required_project(db, user.id, project_id)
    current = aliased(ScenarioVersion)
    latest_version = (
        select(current.id)
        .where(current.scenario_id == Scenario.id)
        .order_by(current.revision.desc())
        .limit(1)
        .scalar_subquery()
    )
    last = (
        db.execute(
            project_runs(user.id, project_id)
            .add_columns(latest_version.label("latest_version_id"))
            .order_by(SimulationRun.created_at.desc(), SimulationRun.id.desc())
            .limit(1)
        )
        .mappings()
        .one_or_none()
    )
    pinned = db.scalar(
        select(DecisionCard).where(DecisionCard.project_id == project_id, DecisionCard.pinned)
    )
    return ProjectDecisionSummary(
        latest_run=RunChoice.model_validate(last) if last else None,
        latest_run_is_current=last["latest_version_id"] == last["scenario_version_id"]
        if last
        else None,
        pinned=DecisionView.model_validate(pinned) if pinned else None,
    )


@router.post("/{project_id}/decisions", status_code=201)
def create_decision(
    project_id: UUID, payload: CreateDecision, db: Database, user: CurrentUser
) -> DecisionView:
    owned_project_for_write(db, user, project_id)
    run_ids = [payload.baseline_run_id, payload.alternative_run_id]
    owned = db.scalars(
        project_runs(user.id, project_id)
        .with_only_columns(SimulationRun.id)
        .where(SimulationRun.id.in_(run_ids))
    ).all()
    if len(owned) != 2:
        raise not_found()
    if payload.pin:
        clear_pin(db, project_id)
    card = DecisionCard(
        project_id=project_id,
        baseline_run_id=payload.baseline_run_id,
        alternative_run_id=payload.alternative_run_id,
        title=payload.title,
        conclusion=payload.conclusion or None,
        pinned=payload.pin,
    )
    db.add(card)
    try:
        db.commit()
    except IntegrityError as error:
        db.rollback()
        raise HTTPException(
            status_code=409,
            detail="Las ejecuciones de la ficha cambiaron. Vuelve a abrir la comparación.",
        ) from error
    return DecisionView.model_validate(card)


def required_card(db: Database, project_id: UUID, card_id: UUID) -> DecisionCard:
    card = db.scalar(
        select(DecisionCard).where(
            DecisionCard.id == card_id, DecisionCard.project_id == project_id
        )
    )
    if card is None:
        raise not_found()
    return card


@router.get("/{project_id}/decisions/{card_id}")
def get_decision(project_id: UUID, card_id: UUID, db: Database, user: CurrentUser) -> DecisionView:
    required_project(db, user.id, project_id)
    return DecisionView.model_validate(required_card(db, project_id, card_id))


@router.put("/{project_id}/decisions/{card_id}/pin")
def pin_decision(project_id: UUID, card_id: UUID, db: Database, user: CurrentUser) -> DecisionView:
    owned_project_for_write(db, user, project_id)
    card = required_card(db, project_id, card_id)
    if not card.pinned:
        clear_pin(db, project_id)
        card.pinned = True
        db.commit()
    return DecisionView.model_validate(card)
