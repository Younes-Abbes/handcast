FROM ghcr.io/astral-sh/uv:0.14-python3.14-trixie-slim AS build
ENV UV_COMPILE_BYTECODE=1 UV_LINK_MODE=copy UV_PYTHON_DOWNLOADS=never
WORKDIR /app
COPY pyproject.toml uv.lock ./
RUN uv sync --locked --no-dev --no-install-project
COPY src ./src
RUN uv sync --locked --no-dev --no-editable

FROM python:3.14-slim-trixie
# Never used at runtime, and its bundled libraries carry known vulnerabilities.
RUN pip uninstall --yes --root-user-action=ignore pip
COPY --from=build /app/.venv /app/.venv
ENV PATH=/app/.venv/bin:$PATH PYTHONUNBUFFERED=1
# Links the published image to this repository.
LABEL org.opencontainers.image.source=https://github.com/Younes-Abbes/handcast
USER 10001
EXPOSE 8000 9000
CMD ["uvicorn", "--factory", "handcast_api.app:create_app", "--host", "0.0.0.0", "--port", "8000", "--no-access-log"]
