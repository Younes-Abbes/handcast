import logging
import random
from collections.abc import AsyncIterator, Iterator
from contextlib import asynccontextmanager
from typing import Annotated

from fastapi import Depends, FastAPI, HTTPException, Request, Response
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from prometheus_client import start_http_server
from pydantic import BaseModel, ConfigDict
from sqlalchemy import text
from sqlalchemy.exc import OperationalError
from sqlalchemy.exc import TimeoutError as PoolTimeoutError
from sqlalchemy.orm import Session

from handcast_api.config import Settings
from handcast_api.db import Model, Rollout, make_engine
from handcast_api.metrics import SESSIONS, MetricsMiddleware
from handcast_api.rollout import pick_model

log = logging.getLogger("handcast_api")


class ModelOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    version: str
    url: str
    sha256: str


class SessionOut(BaseModel):
    """`model` is null when the browser should use the model bundled with the site."""

    model: ModelOut | None


class ModelStatus(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    version: str
    revoked: bool


def get_db(request: Request) -> Iterator[Session]:
    with Session(request.app.state.engine) as session:
        yield session


Db = Annotated[Session, Depends(get_db)]


def create_app(settings: Settings | None = None) -> FastAPI:
    settings = settings or Settings()

    @asynccontextmanager
    async def lifespan(app: FastAPI) -> AsyncIterator[None]:
        app.state.engine = make_engine(str(settings.database_url))
        metrics_server, _ = start_http_server(settings.metrics_port)
        yield
        metrics_server.shutdown()
        metrics_server.server_close()
        app.state.engine.dispose()

    app = FastAPI(title="Handcast API", version="0.1.0", lifespan=lifespan)
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.allowed_origins,
        allow_methods=["GET", "POST"],
        max_age=3600,
    )
    app.add_middleware(MetricsMiddleware)

    @app.exception_handler(OperationalError)
    @app.exception_handler(PoolTimeoutError)
    def database_down(_: Request, error: Exception) -> JSONResponse:
        log.error("Database unavailable: %s", error)
        return JSONResponse({"detail": "Temporarily unavailable"}, status_code=503)

    @app.get("/healthz", include_in_schema=False)
    def healthz() -> dict[str, str]:
        """The process is up. Ignores the database, so an outage there never restarts us."""
        return {"status": "ok"}

    @app.get("/readyz", include_in_schema=False)
    def readyz(db: Db) -> dict[str, str]:
        db.execute(text("SELECT 1"))
        return {"status": "ok"}

    @app.post("/v1/sessions")
    def start_session(db: Db, response: Response) -> SessionOut:
        """Pick a model for a new session. The browser keeps it until the session ends."""
        model = pick_model(db.get(Rollout, 1), random.random())  # noqa: S311
        SESSIONS.labels(model.version if model else "bundled").inc()
        response.headers["Cache-Control"] = "no-store"
        return SessionOut(model=ModelOut.model_validate(model) if model else None)

    @app.get("/v1/models/{version}")
    def model_status(version: str, db: Db, response: Response) -> ModelStatus:
        """Open sessions poll this, so a broken model can be withdrawn while in use."""
        model = db.get(Model, version)
        if model is None:
            raise HTTPException(404, "Unknown model")
        response.headers["Cache-Control"] = "no-store"
        return ModelStatus.model_validate(model)

    return app
