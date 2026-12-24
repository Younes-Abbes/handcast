from datetime import datetime

from sqlalchemy import CheckConstraint, DateTime, Engine, ForeignKey, create_engine, func
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, relationship


class Base(DeclarativeBase):
    pass


class Model(Base):
    """A published model file. Files never change: a new model is a new version."""

    __tablename__ = "models"
    __table_args__ = (CheckConstraint("sha256 ~ '^[0-9a-f]{64}$'", name="models_sha256_check"),)

    version: Mapped[str] = mapped_column(primary_key=True)
    url: Mapped[str]
    sha256: Mapped[str]
    revoked: Mapped[bool] = mapped_column(server_default="false")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class Rollout(Base):
    """The live split. A single row, and the only source of truth for who gets what."""

    __tablename__ = "rollout"
    __table_args__ = (
        CheckConstraint("id = 1", name="rollout_single_row_check"),
        CheckConstraint(
            "challenger_percent BETWEEN 0 AND 100", name="rollout_challenger_percent_check"
        ),
    )

    id: Mapped[int] = mapped_column(primary_key=True, server_default="1")
    champion_version: Mapped[str | None] = mapped_column(ForeignKey("models.version"))
    challenger_version: Mapped[str | None] = mapped_column(ForeignKey("models.version"))
    challenger_percent: Mapped[int] = mapped_column(server_default="0")

    champion: Mapped[Model | None] = relationship(foreign_keys=champion_version, lazy="joined")
    challenger: Mapped[Model | None] = relationship(foreign_keys=challenger_version, lazy="joined")


def make_engine(url: str) -> Engine:
    # Browsers give up after one second and use their built-in model, so fail fast.
    return create_engine(
        url,
        pool_pre_ping=True,
        pool_timeout=2,
        connect_args={"connect_timeout": 2, "options": "-c statement_timeout=2000"},
    )
