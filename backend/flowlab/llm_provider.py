import asyncio
import json
from dataclasses import dataclass
from os import getenv
from typing import Protocol
from urllib.parse import urlsplit

import httpx

from flowlab.assistant_prompts import SYSTEM_BY_OPERATION, Operation

PROVIDER_DEADLINE = 24
MAX_RESPONSE_BYTES = 64 * 1024
LOCAL_HOSTS = {"127.0.0.1", "::1", "localhost", "host.docker.internal"}
MODEL_DEFAULT = "qwen3:4b-instruct"


class ProviderFailure(Exception):
    pass


class ProviderBusy(ProviderFailure):
    pass


class StructuredProvider(Protocol):
    model: str

    async def generate(self, *, operation: Operation, data: str, schema: dict) -> str:
        """Return JSON for independent validation by the caller."""


_capacity = asyncio.Lock()


@dataclass(frozen=True)
class Ollama:
    url: str
    model: str

    async def generate(self, *, operation: Operation, data: str, schema: dict) -> str:
        if _capacity.locked():
            raise ProviderBusy
        async with (
            _capacity,
            httpx.AsyncClient(
                follow_redirects=False, trust_env=False, headers={"Accept-Encoding": "identity"}
            ) as client,
        ):
            try:
                async with (
                    asyncio.timeout(PROVIDER_DEADLINE),
                    client.stream(
                        "POST",
                        self.url + "/api/chat",
                        timeout=httpx.Timeout(PROVIDER_DEADLINE, connect=3),
                        json={
                            "model": self.model,
                            "messages": [
                                {"role": "system", "content": SYSTEM_BY_OPERATION[operation]},
                                {"role": "user", "content": data},
                            ],
                            "format": schema,
                            "stream": False,
                            "think": False,
                            "keep_alive": "2m",
                            "options": {
                                "temperature": 0,
                                "num_ctx": 8192,
                                "num_predict": 1800,
                            },
                        },
                    ) as response,
                ):
                    response.raise_for_status()
                    if response.headers.get("Content-Encoding", "identity") != "identity":
                        raise ProviderFailure
                    body = bytearray()
                    async for chunk in response.aiter_raw(chunk_size=8192):
                        body.extend(chunk)
                        if len(body) > MAX_RESPONSE_BYTES:
                            raise ProviderFailure
                envelope = json.loads(body)
                if envelope.get("done") is not True or envelope.get("done_reason") != "stop":
                    raise ProviderFailure
                content = envelope["message"]["content"]
                if not isinstance(content, str) or not content.strip():
                    raise ProviderFailure
                return content
            except (TimeoutError, httpx.HTTPError, ValueError, AttributeError, KeyError, TypeError):
                raise ProviderFailure from None


def configured_ollama() -> Ollama | None:
    if getenv("FLOWLAB_LLM_PROVIDER") != "ollama":
        return None
    address = getenv("FLOWLAB_OLLAMA_URL", "http://127.0.0.1:11434")
    model = getenv("FLOWLAB_OLLAMA_MODEL", MODEL_DEFAULT)
    try:
        parsed = urlsplit(address)
        if (
            parsed.scheme != "http"
            or parsed.hostname not in LOCAL_HOSTS
            or not parsed.port
            or parsed.username is not None
            or parsed.path not in {"", "/"}
            or parsed.query
            or parsed.fragment
            or model != MODEL_DEFAULT
        ):
            return None
    except ValueError:
        return None
    return Ollama(address.rstrip("/"), model)
