FROM python:3.12-slim AS build
RUN pip install --no-cache-dir uv==0.14.0
WORKDIR /app
ENV UV_COMPILE_BYTECODE=1 UV_LINK_MODE=copy UV_PYTHON_DOWNLOADS=never
COPY pyproject.toml uv.lock ./
RUN uv sync --locked --no-dev --no-install-project
COPY src ./src
RUN uv sync --locked --no-dev --no-editable

FROM python:3.12-slim
RUN useradd --system --no-create-home kloster
COPY --from=build /app/.venv /app/.venv
# Two arenas keep the memory of glibc small on a machine with 512 MB.
ENV PATH=/app/.venv/bin:$PATH PYTHONUNBUFFERED=1 MALLOC_ARENA_MAX=2 KLOSTER_PUBLIC=1
USER kloster
CMD ["python", "-m", "kloster_server"]
