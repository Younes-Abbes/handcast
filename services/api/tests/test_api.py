import re
from collections import Counter

import pytest
from alembic.autogenerate import compare_metadata
from alembic.migration import MigrationContext
from conftest import free_port, settings
from fastapi.testclient import TestClient
from prometheus_client import generate_latest
from sqlalchemy import Engine
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from handcast_api.app import create_app
from handcast_api.db import Base, Model, Rollout
from handcast_api.migrate import upgrade
from handcast_api.rollout import pick_model


def model(version: str, revoked: bool = False) -> Model:
    url = f"https://example.test/{version}.onnx"
    return Model(version=version, url=url, sha256="ab" * 32, revoked=revoked)


def release(db: Session, percent: int = 10, **revoked: bool) -> None:
    db.add_all(model(v, revoked.get(v, False)) for v in ("v1", "v2"))
    db.flush()
    rollout = db.get_one(Rollout, 1)
    rollout.champion_version, rollout.challenger_version = "v1", "v2"
    rollout.challenger_percent = percent
    db.commit()


def rollout(percent: int, champion: Model | None, challenger: Model | None) -> Rollout:
    return Rollout(champion=champion, challenger=challenger, challenger_percent=percent)


@pytest.mark.parametrize("percent", [0, 1, 10, 50, 100])
def test_challenger_gets_exactly_its_share(percent: int) -> None:
    split = rollout(percent, model("v1"), model("v2"))
    picks = Counter(m.version for i in range(1000) if (m := pick_model(split, i / 1000)))
    assert picks["v2"] == percent * 10
    assert picks["v1"] == 1000 - percent * 10


def test_revoked_models_are_never_picked() -> None:
    v1, bad = model("v1"), model("v2", revoked=True)
    assert pick_model(rollout(100, v1, bad), 0) is v1
    assert pick_model(rollout(0, bad, None), 0) is None
    assert pick_model(None, 0) is None


def test_no_release_yet_means_bundled_model(client: TestClient, db: Session) -> None:
    response = client.post("/v1/sessions")
    assert response.status_code == 200
    assert response.json() == {"model": None}
    assert response.headers["cache-control"] == "no-store"


def test_session_gets_a_model(client: TestClient, db: Session) -> None:
    release(db, percent=100)
    assert client.post("/v1/sessions").json() == {
        "model": {"version": "v2", "url": "https://example.test/v2.onnx", "sha256": "ab" * 32}
    }


def test_revoking_reaches_open_and_new_sessions(client: TestClient, db: Session) -> None:
    release(db, percent=100)
    assert client.get("/v1/models/v2").json() == {"version": "v2", "revoked": False}
    db.get_one(Model, "v2").revoked = True
    db.commit()
    assert client.get("/v1/models/v2").json() == {"version": "v2", "revoked": True}
    assert client.post("/v1/sessions").json()["model"]["version"] == "v1"


def test_unknown_model(client: TestClient, db: Session) -> None:
    assert client.get("/v1/models/nope").status_code == 404


@pytest.mark.parametrize("change", [{"challenger_percent": 101}, {"champion_version": "nope"}])
def test_database_rejects_a_bad_rollout(db: Session, change: dict[str, object]) -> None:
    for name, value in change.items():
        setattr(db.get_one(Rollout, 1), name, value)
    with pytest.raises(IntegrityError):
        db.commit()


def test_only_our_site_may_call_from_a_browser(client: TestClient) -> None:
    def allowed(origin: str) -> str | None:
        return client.get("/healthz", headers={"Origin": origin}).headers.get(
            "access-control-allow-origin"
        )

    assert allowed("https://younes-abbes.github.io") == "https://younes-abbes.github.io"
    assert allowed("https://evil.test") is None


def test_metrics_use_route_patterns_not_raw_paths(client: TestClient, db: Session) -> None:
    client.get("/v1/models/secret-path")
    client.get("/random/secret-path")
    text = generate_latest().decode()
    assert re.search(r'http_requests_total{.*route="/v1/models/{version}",status="404"}', text)
    assert 'route="unmatched"' in text
    assert "secret-path" not in text
    assert client.get("/metrics").status_code == 404


def test_database_down_is_a_quick_503_but_still_alive() -> None:
    url = f"postgresql+psycopg://x:y@127.0.0.1:{free_port()}/z"
    with TestClient(create_app(settings(url))) as client:
        assert client.get("/healthz").status_code == 200
        assert client.get("/readyz").status_code == 503
        assert client.post("/v1/sessions").status_code == 503


def test_migrations_match_the_code_and_can_run_twice(database_url: str, engine: Engine) -> None:
    upgrade(database_url)
    with engine.connect() as connection:
        assert compare_metadata(MigrationContext.configure(connection), Base.metadata) == []
