#!/usr/bin/env python3
"""Evaluate the product API against synthetic Spanish descriptions."""

import argparse
import json
import math
import re
import secrets
import time
from dataclasses import dataclass
from datetime import UTC, datetime
from http.cookiejar import CookieJar
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.parse import urlsplit
from urllib.request import (
    HTTPCookieProcessor,
    HTTPRedirectHandler,
    ProxyHandler,
    Request,
    build_opener,
)
from uuid import UUID

CASES_PATH = Path(__file__).with_name("cases.json")
TIMEOUT_SECONDS = 35
MAX_RESPONSE_BYTES = 128 * 1024
SOURCE_CONFIG = {
    "schema_version": 1,
    "horizon_minutes": 20,
    "seed": 73,
    "replications": 1,
    "arrivals": {"interval": {"kind": "constant", "minutes": 2}, "limit": 10},
    "stations": [
        {
            "id": "recepcion",
            "name": "Recepción",
            "capacity": 1,
            "service": {"kind": "constant", "minutes": 3},
        },
    ],
}
OBSERVATION_KEYS = {
    "Rendimiento medio": (18, "ent./h", "throughput", None),
    "Completadas por réplica": (6, "ent.", "completed", None),
    "Pendientes por réplica": (4, "ent.", "pending", None),
    "Espera media": (2.5, "min", "mean_wait", None),
    "Tiempo medio en el sistema": (5.5, "min", "mean_total", None),
    "Utilización de Recepción": (100, "%", "utilization", SOURCE_CONFIG["stations"][0]["id"]),
    "Cola media en Recepción": (1.65, "ent.", "mean_queue", SOURCE_CONFIG["stations"][0]["id"]),
    "Cola máxima en Recepción": (3, "ent.", "max_queue", SOURCE_CONFIG["stations"][0]["id"]),
}
SOURCE_METRICS = {
    "horizon_minutes": 20,
    "seed": 73,
    "admitted": 10,
    "completed": 6,
    "pending": 4,
    "throughput_per_hour": 18,
    "mean_wait_minutes": 2.5,
    "mean_time_in_system_minutes": 5.5,
    "utilization": 1,
    "mean_queue_length": 1.65,
    "max_queue_length": 3,
}


@dataclass(frozen=True)
class Reply:
    status: int | None
    body: dict | list | None
    duration_ms: float
    error: str | None = None


class LocalRedirectPolicy(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


class LocalAPI:
    def __init__(self, url, timeout):
        parsed = urlsplit(url)
        if (
            parsed.scheme not in {"http", "https"}
            or parsed.hostname not in {"127.0.0.1", "localhost", "::1"}
            or parsed.username is not None
            or parsed.password is not None
            or parsed.path not in {"", "/"}
            or parsed.query
            or parsed.fragment
        ):
            raise ValueError("La URL debe apuntar a una instancia local sin credenciales.")
        self.origin = f"{parsed.scheme}://{parsed.netloc}"
        self.timeout = timeout
        self.opener = build_opener(
            ProxyHandler({}), LocalRedirectPolicy(), HTTPCookieProcessor(CookieJar())
        )

    def request(self, method, path, value=None):
        headers = {"Accept": "application/json", "Origin": self.origin}
        data = None
        if value is not None:
            headers["Content-Type"] = "application/json"
            data = json.dumps(value, ensure_ascii=False).encode("utf-8")
        request = Request(self.origin + path, data=data, headers=headers, method=method)
        started = time.monotonic()

        def elapsed():
            return round(1000 * (time.monotonic() - started), 1)

        try:
            with self.opener.open(request, timeout=self.timeout) as response:
                status = response.status
                payload = response.read(MAX_RESPONSE_BYTES + 1)
        except HTTPError as error:
            with error:
                return Reply(error.code, None, elapsed())
        except (URLError, TimeoutError, OSError):
            return Reply(None, None, elapsed(), "No se recibió una respuesta HTTP.")
        if len(payload) > MAX_RESPONSE_BYTES:
            return Reply(status, None, elapsed(), "La respuesta excede 128 KiB.")
        if not payload:
            return Reply(status, None, elapsed())
        try:
            body = json.loads(payload)
        except (ValueError, UnicodeError):
            return Reply(status, None, elapsed(), "La respuesta no es JSON.")
        if not isinstance(body, (dict, list)):
            return Reply(status, None, elapsed(), "La respuesta JSON no es un objeto o una lista.")
        return Reply(status, body, elapsed())


def is_text(value):
    return isinstance(value, str) and bool(value.strip())


def is_number(value, expected):
    if type(value) is int:
        return value == expected
    return (
        type(value) is float
        and math.isfinite(value)
        and math.isclose(value, expected, rel_tol=0, abs_tol=1e-9)
    )


def exact_fields(actual, expected):
    if type(expected) in (int, float):
        return is_number(actual, expected) and (type(expected) is not int or type(actual) is int)
    if isinstance(expected, dict):
        return (
            isinstance(actual, dict)
            and actual.keys() == expected.keys()
            and all(exact_fields(actual[key], value) for key, value in expected.items())
        )
    return type(actual) is type(expected) and actual == expected


def check_draft(case, body):
    if not isinstance(body, dict) or body.keys() != {
        "model",
        "prompt_version",
        "config",
        "clarification",
    }:
        return "La respuesta no conserva el esquema del borrador."
    if not all(is_text(body.get(field)) for field in ("model", "prompt_version")):
        return "Faltan el modelo o la versión efectiva del prompt."
    config, clarification = body["config"], body["clarification"]
    if case["kind"] == "clarification":
        marker = case.get("marker", "")
        if config is not None or not is_text(clarification) or clarification.strip() == marker:
            return "Se esperaba una aclaración en español sin configuración."
        return None

    if not isinstance(config, dict) or clarification is not None:
        return "Se esperaba una configuración completa sin aclaración."
    actual = dict(config)
    stations = actual.pop("stations", None)
    expected = dict(case["expected"])
    expected_stations = expected.pop("stations")
    if not exact_fields(actual, expected):
        return "Los parámetros generales se apartan del caso."
    if not isinstance(stations, list) or len(stations) != len(expected_stations):
        return "La cantidad de estaciones difiere de lo solicitado."
    identifiers = set()
    for index, (station, expected_station) in enumerate(
        zip(stations, expected_stations, strict=True), 1
    ):
        if not isinstance(station, dict):
            return f"La estación {index} no es un objeto."
        fields = dict(station)
        station_id = fields.pop("id", None)
        if not isinstance(station_id, str) or not re.fullmatch(r"[A-Za-z0-9_-]{1,64}", station_id):
            return f"El identificador de la estación {index} es inválido."
        if station_id in identifiers or not exact_fields(fields, expected_station):
            return f"La estación {index} difiere del caso o repite un identificador."
        identifiers.add(station_id)
    return None


def check_source(body):
    if not isinstance(body, dict):
        return "SimPy no devolvió un resultado."
    try:
        actual = source_metrics(body)
    except (KeyError, ValueError, TypeError):
        return "El resultado de SimPy no conserva la estructura de la ejecución de referencia."
    if not all(is_number(actual[key], expected) for key, expected in SOURCE_METRICS.items()):
        return "La ejecución de SimPy difiere del oráculo analítico."
    return None


def source_metrics(body):
    (row,) = body["replications"]
    (station,) = row["stations"]
    return {
        "horizon_minutes": body["horizon_minutes"],
        "seed": body["seed"],
        "admitted": row["admitted"],
        "completed": row["completed"],
        "pending": row["pending"],
        "throughput_per_hour": row["throughput_per_hour"],
        "mean_wait_minutes": row["mean_wait_minutes"],
        "mean_time_in_system_minutes": row["mean_time_in_system_minutes"],
        "utilization": station["utilization"],
        "mean_queue_length": station["mean_queue_length"],
        "max_queue_length": station["max_queue_length"],
    }


def check_explanation(body):
    if not isinstance(body, dict) or body.keys() != {
        "model",
        "prompt_version",
        "observations",
        "inference",
        "proposals",
    }:
        return "La respuesta no conserva la separación de la explicación."
    if not all(is_text(body.get(field)) for field in ("model", "prompt_version")):
        return "Faltan el modelo o la versión efectiva del prompt."
    observations = body["observations"]
    if not isinstance(observations, list) or not 2 <= len(observations) <= 4:
        return "Selecciona entre dos y cuatro observaciones."
    labels = set()
    required_fields = {"label", "value", "unit"}
    for observation in observations:
        if not isinstance(observation, dict) or not (
            required_fields <= observation.keys() <= required_fields | {"reference"}
        ):
            return "Una observación no tiene etiqueta, valor y unidad."
        label = observation["label"]
        if not isinstance(label, str) or label not in OBSERVATION_KEYS or label in labels:
            return "La explicación contiene una observación repetida o ajena a SimPy."
        value, unit, metric, station_id = OBSERVATION_KEYS[label]
        if not is_number(observation["value"], value) or observation["unit"] != unit:
            return "Una observación no coincide con el valor o la unidad de SimPy."
        reference = observation.get("reference")
        if reference is not None and reference != {"metric": metric, "station_id": station_id}:
            return "Una referencia no coincide con la métrica o estación de la ejecución."
        labels.add(label)
    if body["inference"] is not None and not is_text(body["inference"]):
        return "La inferencia debe ser textual o nula."
    proposals = body["proposals"]
    if not isinstance(proposals, list) or len(proposals) > 2 or any(
        not isinstance(proposal, dict)
        or proposal.keys() != {"label", "detail"}
        or not all(is_text(proposal[field]) for field in ("label", "detail"))
        for proposal in proposals
    ):
        return "Las propuestas no están identificadas en una lista aparte."
    if len({proposal["label"] for proposal in proposals}) != len(proposals):
        return "La explicación contiene una propuesta repetida."
    return None


def require(reply, status, description):
    if reply.status != status or reply.error:
        raise ValueError(f"{description}: esperado HTTP {status}; obtenido {reply.status}.")
    if status in {200, 201} and not isinstance(reply.body, dict):
        raise ValueError(f"{description}: la respuesta no es un objeto.")
    return reply.body


def identifier(body):
    value = body.get("id")
    if not isinstance(value, str):
        raise ValueError("La respuesta carece de un identificador.")
    return str(UUID(value))


def create_run(api, project_id, cases):
    base = f"/api/projects/{project_id}/scenarios"
    scenario = require(
        api.request("POST", base, {"name": "Referencia analítica", "config": SOURCE_CONFIG}),
        201,
        "Crear escenario de referencia",
    )
    path = f"{base}/{identifier(scenario)}/runs"
    reply = api.request("POST", path)
    case = entry(
        "PERSISTED-SIMPY",
        reply,
        201,
        lambda body: check_source(body.get("result") if isinstance(body, dict) else None),
    )
    cases.append(case)
    if not case["pass"]:
        raise ValueError(case["error"])
    run = reply.body
    case["source_metrics"] = source_metrics(run["result"])
    return path, identifier(run)


def check_runs(body, run_id):
    if (
        not isinstance(body, list)
        or len(body) != 1
        or not isinstance(body[0], dict)
        or body[0].get("id") != run_id
    ):
        return "Pedir una explicación cambió las ejecuciones guardadas."
    return None


def entry(case_id, reply, expected, check=None, record_answer=False):
    error = reply.error
    if not error and reply.status != expected:
        error = f"Esperado HTTP {expected}; obtenido {reply.status}."
    if not error and check:
        error = check(reply.body)
    result = {
        "id": case_id,
        "pass": error is None,
        "status": reply.status,
        "duration_ms": reply.duration_ms,
        "error": error,
    }
    if record_answer and isinstance(reply.body, dict):
        fields = (
            "model",
            "prompt_version",
            "config",
            "clarification",
            "observations",
            "inference",
            "proposals",
        )
        result["answer"] = {key: reply.body[key] for key in fields if key in reply.body}
    return result


def evaluate(api, mode, report):
    state = require(api.request("GET", "/api/assistant/status"), 200, "Estado del asistente")
    enabled = mode == "live"
    if (
        not state
        or state.get("enabled") is not enabled
        or (enabled and not is_text(state.get("model")))
    ):
        raise ValueError("El estado del producto no coincide con el modo de evaluación.")
    report["provider"] = {"enabled": enabled, "model": state.get("model")}
    cases = report["cases"]
    manual = api.request("POST", "/api/simulations", SOURCE_CONFIG)
    cases.append(entry("MANUAL", manual, 200, check_source))
    if not cases[-1]["pass"]:
        raise ValueError("La simulación manual no coincide con el oráculo de referencia.")

    require(
        api.request(
            "POST",
            "/api/auth/register",
            {
                "email": f"eval-asistente-{secrets.token_hex(5)}@example.com",
                "password": secrets.token_urlsafe(24),
            },
        ),
        201,
        "Registrar cuenta efímera",
    )
    project = None
    try:
        if enabled:
            drafts = json.loads(CASES_PATH.read_text(encoding="utf-8"))
            for case in drafts:
                description = {"description": case["description"]}
                reply = api.request("POST", "/api/assistant/drafts", description)
                row = entry(case["id"], reply, 200, lambda body: check_draft(case, body), True)
                cases.append(row)
        else:
            description = {"description": "Simula una recepción con dos puestos."}
            reply = api.request("POST", "/api/assistant/drafts", description)
            cases.append(entry("F01-draft", reply, 503))

        cases.append(
            entry(
                "DRAFTS-read-only",
                api.request("GET", "/api/projects"),
                200,
                lambda body: None if body == [] else "El borrador cambió los proyectos guardados.",
            )
        )
        created = api.request("POST", "/api/projects", {"name": "Evaluación de asistencia"})
        project = identifier(require(created, 201, "Crear proyecto"))
        runs_url, run_id = create_run(api, project, cases)
        reply = api.request("POST", f"/api/projects/{project}/runs/{run_id}/explanation")
        if enabled:
            cases.append(entry("E01", reply, 200, check_explanation, True))
        else:
            cases.append(entry("F01-explanation", reply, 503))
        cases.append(
            entry(
                "EXPLANATION-read-only",
                api.request("GET", runs_url),
                200,
                lambda body: check_runs(body, run_id),
            )
        )
    finally:
        if project is not None:
            cases.append(
                entry("CLEANUP-project", api.request("DELETE", f"/api/projects/{project}"), 204)
            )
        cases.append(entry("CLEANUP-session", api.request("POST", "/api/auth/logout"), 204))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--url", required=True)
    parser.add_argument("--mode", choices=("live", "disabled"), required=True)
    parser.add_argument("--disposable", action="store_true", required=True)
    parser.add_argument("--report", type=Path, required=True)
    parser.add_argument("--timeout", type=float, default=TIMEOUT_SECONDS)
    args = parser.parse_args()
    if not 0 < args.timeout <= 90:
        parser.error("El timeout debe ser mayor que cero y no superar 90 s.")
    if args.report.exists():
        parser.error("La ruta de reporte ya existe. Elige una nueva.")
    report = {
        "mode": args.mode,
        "started_at_utc": datetime.now(UTC).isoformat(),
        "cases": [],
        "semantic_review": "pending" if args.mode == "live" else "not_applicable",
    }
    try:
        evaluate(LocalAPI(args.url, args.timeout), args.mode, report)
    except ValueError as error:
        report["setup_error"] = str(error)
    report["all_automatic_checks_pass"] = (
        bool(report["cases"])
        and "setup_error" not in report
        and all(case["pass"] for case in report["cases"])
    )
    with args.report.open("x", encoding="utf-8") as target:
        json.dump(report, target, ensure_ascii=False, indent=2)
        target.write("\n")
    print(f"Informe guardado en {args.report}.")
    return 0 if report["all_automatic_checks_pass"] else 1


if __name__ == "__main__":
    raise SystemExit(main())
