from typing import Annotated, TypedDict

from mcp.server.fastmcp import FastMCP
from mcp.server.fastmcp.exceptions import ToolError
from pydantic import StringConstraints

from flowlab.assistant_prompts import Operation
from flowlab.llm_provider import ProviderFailure, configured_ollama
from flowlab.mcp_gateway import MCP_TOOL

server = FastMCP("FlowLab · Ollama")


class GeneratedJSON(TypedDict):
    json: str


@server.tool(name=MCP_TOOL, structured_output=True)
async def generate(
    operation: Operation,
    data: Annotated[str, StringConstraints(min_length=1, max_length=8192)],
    schema: dict,
) -> GeneratedJSON:
    """Request a JSON draft or select allowed references from the supplied evidence."""
    backend = configured_ollama()
    if backend is None:
        raise ToolError("Proveedor local desactivado.")
    try:
        return {"json": await backend.generate(operation=operation, data=data, schema=schema)}
    except ProviderFailure:
        raise ToolError("Sin respuesta estructurada del proveedor local.") from None


if __name__ == "__main__":
    server.run(transport="stdio")
