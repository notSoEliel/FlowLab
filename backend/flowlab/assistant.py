import json
from typing import Annotated, Literal, Self
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, StringConstraints, ValidationError, field_validator, model_validator
from sqlalchemy import select

from flowlab.assistant_analysis import Evidence, Observation, Proposal, Selection, evidence_for
from flowlab.assistant_prompts import (
    DRAFT_PROMPT_VERSION,
    EXPLAIN_PROMPT_VERSION,
    Operation,
)
from flowlab.auth import CurrentUser, browser_request
from flowlab.contracts import InputModel, SimulationConfig, SimulationResult
from flowlab.database import Database
from flowlab.llm_provider import (
    ProviderBusy,
    ProviderFailure,
    StructuredProvider,
)
from flowlab.mcp_gateway import configured_provider
from flowlab.persistence_models import Project, Scenario, ScenarioVersion, SimulationRun
from flowlab.projects import ScenarioInput, not_found, validate_text

router = APIRouter(tags=["assistant"], dependencies=[Depends(browser_request)])


class AssistantStatus(BaseModel):
    enabled: bool
    model: str | None


class DraftRequest(InputModel):
    description: Annotated[
        str, StringConstraints(strip_whitespace=True, min_length=1, max_length=2400)
    ]

    _description_is_valid = field_validator("description")(validate_text)


Reason = Literal["missing_parameters", "unsupported", "invalid_description"]
CLARIFICATIONS: dict[Reason, str] = {
    "missing_parameters": (
        "Indica el horizonte, la semilla, las réplicas y el límite de llegadas. Describe el "
        "intervalo entre llegadas y detalla el orden, la capacidad y el tiempo de cada estación."
    ),
    "unsupported": (
        "Describe una secuencia lineal sin rutas alternativas, con tiempos fijos o exponenciales."
    ),
    "invalid_description": "Describe el proceso operativo que quieres modelar.",
}


class DraftSelection(InputModel):
    config: SimulationConfig | None
    reason: Reason | None

    @model_validator(mode="after")
    def verify_outcome(self) -> Self:
        if (self.config is None) == (self.reason is None):
            raise ValueError("Se requiere un borrador o una razón de aclaración.")
        if self.config is not None:
            ScenarioInput.verify_station_text(self.config)
            arrivals = self.config.arrivals
            if arrivals.interval is None and arrivals.limit != 0:
                raise ValueError("El borrador debe declarar cero llegadas sin intervalo.")
        return self


class DraftResponse(BaseModel):
    model: str
    prompt_version: str
    config: SimulationConfig | None
    clarification: str | None


class ExplanationResponse(BaseModel):
    model: str
    prompt_version: str
    observations: list[Observation]
    inference: str | None
    proposals: list[Proposal]


def required_provider() -> StructuredProvider:
    provider = configured_provider()
    if provider is None:
        raise HTTPException(503, "El asistente local está desactivado.")
    return provider


async def generate(
    provider: StructuredProvider, operation: Operation, data: dict, schema: dict
) -> str:
    try:
        return await provider.generate(
            operation=operation,
            data=json.dumps(data, ensure_ascii=False),
            schema=schema,
        )
    except ProviderBusy:
        raise HTTPException(
            429, "El asistente está ocupado. Vuelve a intentarlo en unos segundos."
        ) from None
    except ProviderFailure:
        raise HTTPException(503, "El proveedor de IA local no respondió correctamente.") from None


def read_only_user(db: Database, user: CurrentUser) -> UUID:
    db.rollback()
    return user.id


def stored_evidence(project_id: UUID, run_id: UUID, db: Database, user: CurrentUser) -> Evidence:
    row = db.execute(
        select(ScenarioVersion.config, SimulationRun.result)
        .select_from(SimulationRun)
        .join(ScenarioVersion, ScenarioVersion.id == SimulationRun.scenario_version_id)
        .join(Scenario, Scenario.id == ScenarioVersion.scenario_id)
        .join(Project, Project.id == Scenario.project_id)
        .where(Project.id == project_id, Project.owner_id == user.id, SimulationRun.id == run_id)
    ).one_or_none()
    db.rollback()
    if row is None:
        raise not_found()
    try:
        config = SimulationConfig.model_validate(row.config)
        result = SimulationResult.model_validate(row.result)
        if (
            config.horizon_minutes != result.horizon_minutes
            or config.replications != len(result.replications)
            or config.seed != result.seed
        ):
            raise ValueError("Metadatos inconsistentes.")
        return evidence_for(config, result)
    except ValueError:
        raise HTTPException(409, "La ejecución guardada no se puede interpretar.") from None


@router.get("/api/assistant/status")
def assistant_status() -> AssistantStatus:
    provider = configured_provider()
    return AssistantStatus(enabled=provider is not None, model=provider.model if provider else None)


@router.post("/api/assistant/drafts", dependencies=[Depends(read_only_user)])
async def create_draft(payload: DraftRequest) -> DraftResponse:
    provider = required_provider()
    raw = await generate(
        provider,
        "draft",
        {"description": payload.description},
        DraftSelection.model_json_schema(),
    )
    try:
        output = DraftSelection.model_validate_json(raw)
    except ValidationError:
        raise HTTPException(
            502, "El asistente no produjo un borrador válido. Revisa la descripción."
        ) from None
    return DraftResponse(
        model=provider.model,
        prompt_version=DRAFT_PROMPT_VERSION,
        config=output.config,
        clarification=CLARIFICATIONS[output.reason] if output.reason is not None else None,
    )


@router.post("/api/projects/{project_id}/runs/{run_id}/explanation")
async def explain_saved_run(
    evidence: Annotated[Evidence, Depends(stored_evidence)],
) -> ExplanationResponse:
    provider = required_provider()
    raw = await generate(provider, "explanation", evidence.choices(), evidence.selection_schema())
    try:
        output = Selection.model_validate_json(raw)
        evidence.verify(output)
    except ValueError:
        raise HTTPException(
            502, "El asistente no produjo una interpretación verificable."
        ) from None
    return ExplanationResponse(
        model=provider.model,
        prompt_version=EXPLAIN_PROMPT_VERSION,
        observations=[evidence.facts[key] for key in output.facts],
        inference=evidence.inferences[output.inference] if output.inference is not None else None,
        proposals=[evidence.proposals[key] for key in output.proposals],
    )
