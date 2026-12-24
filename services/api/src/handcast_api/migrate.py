"""Brings the database up to date: python -m handcast_api.migrate"""

from alembic import command
from alembic.config import Config
from sqlalchemy import text

from handcast_api.config import Settings
from handcast_api.db import make_engine

# Any fixed number: replicas starting together must migrate one at a time.
LOCK_ID = 7265001


def config() -> Config:
    result = Config()
    result.set_main_option("script_location", "handcast_api:migrations")
    return result


def upgrade(database_url: str) -> None:
    engine = make_engine(database_url)
    with engine.begin() as connection:
        connection.execute(text("SET LOCAL statement_timeout = 0"))
        connection.execute(text("SELECT pg_advisory_xact_lock(:id)"), {"id": LOCK_ID})
        alembic = config()
        alembic.attributes["connection"] = connection
        command.upgrade(alembic, "head")
    engine.dispose()


if __name__ == "__main__":
    upgrade(str(Settings().database_url))
