from fastapi import FastAPI, Request
from fastapi.exception_handlers import http_exception_handler
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse, Response
from sqlalchemy.exc import OperationalError, ProgrammingError, TimeoutError
from starlette.exceptions import HTTPException

from flowlab.assistant import router as assistant_router
from flowlab.auth import router as auth_router
from flowlab.contracts import MAX_VISITS, SimulationConfig, SimulationResult
from flowlab.database import DATABASE_UNAVAILABLE
from flowlab.decisions import router as decisions_router
from flowlab.demos import router as demos_router
from flowlab.experiments import router as experiments_router
from flowlab.laboratory import router as laboratory_router
from flowlab.project_comparison import router as comparison_router
from flowlab.projects import router as projects_router
from flowlab.request_limits import RequestBodyLimit
from flowlab.simulation import simulate

app = FastAPI(title="FlowLab API", version="0.4.0")
app.add_middleware(RequestBodyLimit)
app.include_router(assistant_router)
app.include_router(auth_router)
app.include_router(demos_router)
app.include_router(laboratory_router)
app.include_router(projects_router)
app.include_router(comparison_router)
app.include_router(experiments_router)
app.include_router(decisions_router)

VALIDATION_MESSAGES = {
    "duplicate_station_id": "Cada estación debe tener un identificador único.",
    "visit_budget_exceeded": f"El escenario supera el límite de {MAX_VISITS} visitas posibles.",
    "extra_forbidden": "El modelo incluye un campo no admitido.",
    "missing": "Falta un campo obligatorio.",
    "json_invalid": "La solicitud no contiene JSON válido.",
    "union_tag_invalid": "Selecciona una distribución conocida.",
    "union_tag_not_found": "Indica el tipo de distribución.",
}


@app.exception_handler(HTTPException)
async def report_http_error(request: Request, exc: HTTPException) -> Response:
    response = await http_exception_handler(request, exc)
    response.headers["Cache-Control"] = "no-store"
    return response


@app.exception_handler(OperationalError)
@app.exception_handler(TimeoutError)
async def report_unavailable_database(_: Request, __: Exception) -> JSONResponse:
    return JSONResponse(status_code=503, content={"detail": DATABASE_UNAVAILABLE})


@app.exception_handler(ProgrammingError)
async def report_missing_database_schema(_: Request, exc: ProgrammingError) -> JSONResponse:
    if getattr(exc.orig, "sqlstate", None) == "42P01":
        return JSONResponse(status_code=503, content={"detail": DATABASE_UNAVAILABLE})
    raise exc


@app.exception_handler(RequestValidationError)
async def report_validation_error(_: Request, exc: RequestValidationError) -> JSONResponse:
    return JSONResponse(
        status_code=422,
        headers={"Cache-Control": "no-store"},
        content={
            "detail": [
                {
                    "type": error["type"],
                    "loc": error["loc"][:-1]
                    if error["type"] == "extra_forbidden"
                    else error["loc"],
                    "msg": VALIDATION_MESSAGES.get(
                        error["type"], "El valor o formato no es válido."
                    ),
                }
                for error in exc.errors()[:20]
            ]
        },
    )


@app.get("/api/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


@app.post(
    "/api/simulations",
    response_model=SimulationResult,
    responses={413: {"description": "Cuerpo mayor de 64 KiB"}},
)
def run_simulation(config: SimulationConfig) -> SimulationResult:
    return simulate(config)
