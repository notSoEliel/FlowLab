FROM ghcr.io/astral-sh/uv:0.11.6 AS uv
FROM python:3.12-slim

COPY --from=uv /uv /usr/local/bin/uv
WORKDIR /opt/flowlab
ENV UV_PYTHON_DOWNLOADS=never UV_LINK_MODE=copy PYTHONUNBUFFERED=1 PATH="/opt/flowlab/.venv/bin:$PATH"
COPY pyproject.toml uv.lock ./
RUN --mount=type=cache,target=/root/.cache/uv uv sync --locked --no-dev --no-install-project
COPY flowlab/ ./flowlab/
COPY alembic.ini ./
COPY migrations/ ./migrations/
RUN useradd --uid 10001 --no-create-home --shell /usr/sbin/nologin flowlab
USER flowlab
EXPOSE 8000
CMD ["uvicorn", "flowlab.main:app", "--host", "0.0.0.0", "--port", "8000"]
