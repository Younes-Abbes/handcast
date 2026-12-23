from pydantic import PostgresDsn
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Read from HANDCAST_* environment variables."""

    model_config = SettingsConfigDict(env_prefix="HANDCAST_")

    database_url: PostgresDsn
    allowed_origins: list[str] = ["https://younes-abbes.github.io"]
    # Kept off the public port, so the ingress never exposes metrics.
    metrics_port: int = 9000
