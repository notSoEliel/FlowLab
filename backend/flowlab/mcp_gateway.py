import asyncio
import sys
from dataclasses import dataclass

from mcp import ClientSession, StdioServerParameters
from mcp.client.stdio import stdio_client
from mcp.shared.exceptions import McpError

from flowlab.assistant_prompts import Operation
from flowlab.llm_provider import (
    MAX_RESPONSE_BYTES,
    ProviderBusy,
    ProviderFailure,
    configured_ollama,
)

MCP_TOOL = "generar_salida_estructurada"
MCP_DEADLINE = 27
_slot = asyncio.Lock()


@dataclass(frozen=True)
class McpOllama:
    model: str
    url: str

    async def generate(self, *, operation: Operation, data: str, schema: dict) -> str:
        if _slot.locked():
            raise ProviderBusy
        server = StdioServerParameters(
            command=sys.executable,
            args=["-m", "flowlab.ollama_mcp"],
            env={
                "FLOWLAB_LLM_PROVIDER": "ollama",
                "FLOWLAB_OLLAMA_URL": self.url,
                "FLOWLAB_OLLAMA_MODEL": self.model,
            },
        )
        async with _slot:
            try:
                async with (
                    asyncio.timeout(MCP_DEADLINE),
                    stdio_client(server) as (read, write),
                    ClientSession(read, write) as session,
                ):
                    await session.initialize()
                    result = await session.call_tool(
                        MCP_TOOL, {"operation": operation, "data": data, "schema": schema}
                    )
            except (TimeoutError, OSError, McpError, ExceptionGroup):
                raise ProviderFailure from None
        content = (result.structuredContent or {}).get("json")
        if (
            result.isError
            or not isinstance(content, str)
            or len(content.encode("utf-8")) > MAX_RESPONSE_BYTES
        ):
            raise ProviderFailure
        return content


def configured_provider() -> McpOllama | None:
    backend = configured_ollama()
    if backend is None:
        return None
    return McpOllama(backend.model, backend.url)
