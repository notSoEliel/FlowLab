import json
from asyncio import run, sleep
from copy import deepcopy
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from threading import Event, Thread

import httpx
import pytest
from pydantic import ValidationError

from flowlab import llm_provider
from flowlab.assistant import DraftSelection
from flowlab.assistant_analysis import Observation, Selection, evidence_for
from flowlab.contracts import SimulationConfig
from flowlab.llm_provider import Ollama, ProviderFailure, configured_ollama
from flowlab.mcp_gateway import McpOllama
from flowlab.simulation import simulate


class ResponseStream(httpx.AsyncByteStream):
    def __init__(self, content: bytes):
        self.content = content

    async def __aiter__(self):
        yield self.content


@pytest.mark.parametrize(
    "invalid",
    [
        "bad_capacity",
        "duplicate_station",
        "nul_in_station",
        "invalid_outcome",
        "schedule_budget",
        "missing_interval",
    ],
)
def test_llm_draft_obeys_simulation_and_storage_contract(linear_config, invalid):
    config = deepcopy(linear_config)
    original = config["stations"][0]
    reason = None
    match invalid:
        case "bad_capacity":
            original["capacity"] = 65
        case "duplicate_station":
            config["stations"].append(original)
        case "nul_in_station":
            original["name"] = "Recepción\0"
        case "invalid_outcome":
            reason = "missing_parameters"
        case "schedule_budget":
            config["arrivals"]["limit"] = 5_000
            config["replications"] = 32
        case "missing_interval":
            config["arrivals"]["interval"] = None
    with pytest.raises(ValidationError):
        DraftSelection.model_validate_json(json.dumps({"config": config, "reason": reason}))


def test_explanation_reuses_exact_data_and_omits_undefined_wait(linear_config):
    linear_config["arrivals"] = {"interval": None, "limit": 0}
    linear_config["stations"][0]["name"] = "Nombre del proceso que no se envía al proveedor"
    parsed = SimulationConfig.model_validate(linear_config)
    evidence = evidence_for(parsed, simulate(parsed))
    assert "mean_wait" not in evidence.facts and "mean_total" not in evidence.facts
    assert evidence.facts["throughput"].value == 0
    assert evidence.facts["throughput"].model_dump()["reference"] == {
        "metric": "throughput",
        "station_id": None,
    }
    assert parsed.stations[0].name not in json.dumps(evidence.choices())
    evidence.verify(Selection(facts=["throughput", "pending"], inference=None, proposals=[]))
    for facts in (["throughput", "throughput"], ["invented", "pending"], ["mean_wait", "pending"]):
        with pytest.raises(ValueError, match="Referencias"):
            evidence.verify(Selection(facts=facts, inference=None, proposals=[]))


def test_explanation_references_duplicate_station_names_by_historical_id(linear_config):
    first = linear_config["stations"][0]
    first.update(id="intake-original", name="Recepción histórica")
    linear_config["stations"].append({**first, "id": "review-original"})
    historic = SimulationConfig.model_validate(linear_config)
    evidence = evidence_for(historic, simulate(historic))
    expected = {
        "throughput": ("throughput", None),
        "completed": ("completed", None),
        "pending": ("pending", None),
        "mean_wait": ("mean_wait", None),
        "mean_total": ("mean_total", None),
        "util_1": ("utilization", "intake-original"),
        "queue_1": ("mean_queue", "intake-original"),
        "peak_1": ("max_queue", "intake-original"),
        "util_2": ("utilization", "review-original"),
        "queue_2": ("mean_queue", "review-original"),
        "peak_2": ("max_queue", "review-original"),
    }
    assert {
        key: observation.model_dump()["reference"] for key, observation in evidence.facts.items()
    } == {
        key: {"metric": metric, "station_id": station_id}
        for key, (metric, station_id) in expected.items()
    }
    assert evidence.facts["util_1"].label == evidence.facts["util_2"].label
    choices = evidence.choices()
    assert choices["facts"] == {
        key: {"value": item.value, "unit": item.unit} for key, item in evidence.facts.items()
    }
    assert evidence.selection_schema()["properties"]["facts"]["items"]["enum"] == list(expected)
    assert (
        Observation(label="Rendimiento medio", value=18, unit="ent./h").model_dump()["reference"]
        is None
    )


def test_explanation_never_proposes_capacity_outside_contract(linear_config):
    linear_config["arrivals"] = {"interval": {"kind": "constant", "minutes": 0.01}, "limit": 1000}
    linear_config["stations"][0]["capacity"] = 64
    parsed = SimulationConfig.model_validate(linear_config)
    evidence = evidence_for(parsed, simulate(parsed))
    assert evidence.facts["queue_1"].value > 0
    assert "queue_signal" in evidence.inferences
    assert not evidence.proposals
    with pytest.raises(ValueError, match="Referencias"):
        evidence.verify(
            Selection(facts=["queue_1", "util_1"], inference=None, proposals=["extra_resource"])
        )


def test_only_explicit_local_provider_is_allowed(monkeypatch):
    monkeypatch.delenv("FLOWLAB_LLM_PROVIDER", raising=False)
    assert configured_ollama() is None
    monkeypatch.setenv("FLOWLAB_LLM_PROVIDER", "ollama")
    monkeypatch.setenv("FLOWLAB_OLLAMA_URL", "http://host.docker.internal:11434")
    assert isinstance(configured_ollama(), Ollama)
    monkeypatch.setenv("FLOWLAB_OLLAMA_MODEL", "model:cloud")
    assert configured_ollama() is None
    monkeypatch.delenv("FLOWLAB_OLLAMA_MODEL")
    for url in [
        "https://example.com:11434",
        "http://127.0.0.1:11434/api/chat",
        "http://localhost@example.com:11434",
    ]:
        monkeypatch.setenv("FLOWLAB_OLLAMA_URL", url)
        assert configured_ollama() is None


@pytest.mark.parametrize("failure", [None, "size", "timeout", "redirect", "truncation"])
def test_provider_constraints_and_isolated_failures(monkeypatch, failure):
    original_client = httpx.AsyncClient
    seen = Event()

    async def respond(request):
        if seen.is_set():
            raise AssertionError("El proveedor siguió una redirección.")
        seen.set()
        sent = json.loads(request.content)
        assert sent["messages"][0]["role"] == "system"
        assert sent["messages"][1] == {"role": "user", "content": "entrada"}
        assert sent["format"] == {"type": "object"}
        assert "tools" not in sent and sent["think"] is False
        if failure == "size":
            return httpx.Response(
                200, stream=ResponseStream(b"x" * (llm_provider.MAX_RESPONSE_BYTES + 1))
            )
        if failure == "timeout":
            await sleep(1)
        if failure == "redirect":
            return httpx.Response(307, headers={"Location": "http://example.com"})
        envelope = {
            "done": True,
            "done_reason": "length" if failure == "truncation" else "stop",
            "message": {"content": "{}"},
        }
        return httpx.Response(200, stream=ResponseStream(json.dumps(envelope).encode()))

    def mocked_client(**kwargs):
        assert kwargs["follow_redirects"] is False
        assert kwargs["trust_env"] is False
        return original_client(transport=httpx.MockTransport(respond), **kwargs)

    monkeypatch.setattr(llm_provider.httpx, "AsyncClient", mocked_client)
    if failure == "timeout":
        monkeypatch.setattr(llm_provider, "PROVIDER_DEADLINE", 0.05)
    provider = Ollama("http://127.0.0.1:11434", "fixture")
    call = provider.generate(operation="draft", data="entrada", schema={"type": "object"})
    if failure is None:
        assert run(call) == "{}"
    else:
        with pytest.raises(ProviderFailure):
            run(call)
    assert seen.is_set()
    assert not llm_provider._capacity.locked()


def test_gateway_calls_the_stdio_tool_and_only_sends_data_to_ollama():
    calls = []

    class OllamaStub(BaseHTTPRequestHandler):
        def do_POST(self):
            calls.append(
                (self.path, json.loads(self.rfile.read(int(self.headers["Content-Length"]))))
            )
            envelope = {"done": True, "done_reason": "stop", "message": {"content": '{"ok":true}'}}
            body = json.dumps(envelope).encode()
            self.send_response(200)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)

    with ThreadingHTTPServer(("127.0.0.1", 0), OllamaStub) as server:
        worker = Thread(target=server.serve_forever, daemon=True)
        worker.start()
        try:
            provider = McpOllama("qwen3:4b-instruct", f"http://127.0.0.1:{server.server_port}")
            raw = run(
                provider.generate(
                    operation="draft",
                    data='{"description":"caso sintético"}',
                    schema={"type": "object"},
                )
            )
        finally:
            server.shutdown()
            worker.join()
    assert json.loads(raw) == {"ok": True}
    assert len(calls) == 1
    path, sent = calls[0]
    assert path == "/api/chat"
    assert sent["model"] == "qwen3:4b-instruct"
    assert sent["messages"][0]["role"] == "system"
    assert sent["messages"][1] == {"role": "user", "content": '{"description":"caso sintético"}'}
