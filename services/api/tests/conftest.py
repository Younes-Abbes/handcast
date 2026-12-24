import socket
from collections.abc import Iterator

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import Engine, text
from sqlalchemy.orm import Session
from testcontainers.community.postgres import PostgresContainer

from handcast_api.app import create_app
from handcast_api.config import Settings
from handcast_api.db import make_engine
from handcast_api.migrate import upgrade


@pytest.fixture(scope="session")
def database_url() -> Iterator[str]:
    with PostgresContainer("postgres:18-alpine", driver="psycopg") as postgres:
        url = postgres.get_connection_url()
        upgrade(url)
        yield url


@pytest.fixture(scope="session")
def engine(database_url: str) -> Iterator[Engine]:
    engine = make_engine(database_url)
    yield engine
    engine.dispose()


@pytest.fixture
def db(engine: Engine) -> Iterator[Session]:
    with engine.begin() as connection:
        connection.execute(text("DELETE FROM rollout"))
        connection.execute(text("DELETE FROM models"))
        connection.execute(text("INSERT INTO rollout DEFAULT VALUES"))
    with Session(engine) as session:
        yield session


def free_port() -> int:
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        port: int = s.getsockname()[1]
        return port


def settings(url: str) -> Settings:
    return Settings.model_validate({"database_url": url, "metrics_port": free_port()})


@pytest.fixture(scope="session")
def client(database_url: str) -> Iterator[TestClient]:
    with TestClient(create_app(settings(database_url))) as client:
        yield client
