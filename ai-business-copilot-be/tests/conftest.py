"""Test setup: an isolated database per test and a logged-in client helper.

Environment variables are set before ``app`` is imported because settings are
read at import time. When the five ``DB_*`` variables are present (as in the
PostgreSQL CI job) the suite runs against PostgreSQL instead of SQLite.
"""

import os
import secrets
import tempfile
from datetime import date, timedelta

os.environ.setdefault("APP_ENV", "test")
os.environ["DATABASE_PATH"] = os.path.join(tempfile.mkdtemp(prefix="orbit-tests-"), "bootstrap.db")
os.environ["JWT_SECRET"] = secrets.token_urlsafe(48)
# Generated per run so no credential is written in the repository. setdefault keeps
# the value stable when test modules import this file a second time.
TEST_PASSWORD = os.environ.setdefault("SEED_USER_PASSWORD", secrets.token_urlsafe(16))
os.environ.pop("OPENAI_API_KEY", None)

import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

from app import database, store  # noqa: E402
from app.auth import login_limiter  # noqa: E402
from app.database import DatabaseSettings  # noqa: E402
from app.main import app  # noqa: E402

TABLES = ("approvals", "audit_logs", "notifications", "tasks", "customers", "users")


@pytest.fixture(autouse=True)
def fresh_db(tmp_path, monkeypatch):
    monkeypatch.delenv("OPENAI_API_KEY", raising=False)
    if database.SETTINGS.engine == "postgresql":
        with database.session() as db:
            for table in TABLES:
                db.execute(f"DROP TABLE IF EXISTS {table} CASCADE")  # noqa: S608
    else:
        monkeypatch.setattr(database, "SETTINGS", DatabaseSettings(engine="sqlite", sqlite_path=tmp_path / "orbit.db"))
    store.init_db()
    login_limiter.reset()
    yield


@pytest.fixture
def client():
    with TestClient(app) as test_client:
        yield test_client


@pytest.fixture
def login(client):
    def _login(role: str = "admin", password: str = TEST_PASSWORD):
        response = client.post("/api/auth/login", json={"email": f"{role}@orbit.local", "password": password})
        assert response.status_code == 200, response.text
        return response.json()

    return _login


@pytest.fixture
def admin(client, login):
    login("admin")
    return client


def future(days: int = 7) -> str:
    return (date.today() + timedelta(days=days)).isoformat()


def past(days: int = 1) -> str:
    return (date.today() - timedelta(days=days)).isoformat()
