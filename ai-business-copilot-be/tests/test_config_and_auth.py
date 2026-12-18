import secrets

import pytest

from app.auth import LoginRateLimiter
from app.config import load_settings


def test_development_defaults():
    settings = load_settings({})
    assert settings.environment == "development"
    assert len(settings.jwt_secret) >= 32
    assert settings.session_cookie_secure is False
    assert settings.seed_password_generated is True
    assert len(settings.seed_user_password) >= 12
    assert load_settings({}).seed_user_password != settings.seed_user_password
    assert settings.frontend_origins == ("http://localhost:3000",)
    assert settings.openai_model == "gpt-5-mini"


def test_placeholder_secret_is_replaced_in_development():
    settings = load_settings({"JWT_SECRET": "change-this-in-production"})
    assert settings.jwt_secret != "change-this-in-production"
    assert load_settings({}).jwt_secret != settings.jwt_secret


@pytest.mark.parametrize("secret", ["", "change-this-in-production", "too-short"])
def test_production_requires_strong_secret(secret):
    with pytest.raises(RuntimeError, match="JWT_SECRET"):
        load_settings({"APP_ENV": "production", "JWT_SECRET": secret})


def test_production_settings():
    settings = load_settings({"APP_ENV": "production", "JWT_SECRET": "s" * 40, "FRONTEND_ORIGIN": "https://a.vn, https://b.vn/"})
    assert settings.is_production
    assert settings.session_cookie_secure is True
    assert settings.seed_user_password is None
    assert settings.frontend_origins == ("https://a.vn", "https://b.vn")


def test_cookie_secure_can_be_overridden():
    assert load_settings({"SESSION_COOKIE_SECURE": "true"}).session_cookie_secure is True


@pytest.mark.parametrize(("key", "value"), [("SESSION_HOURS", "abc"), ("SESSION_HOURS", "0"), ("OPENAI_TIMEOUT_SECONDS", "soon")])
def test_invalid_numbers_are_rejected(key, value):
    with pytest.raises(RuntimeError, match=key):
        load_settings({key: value})


def test_rate_limiter_blocks_and_expires():
    now = [1000.0]
    limiter = LoginRateLimiter(max_attempts=3, window_seconds=60, clock=lambda: now[0])
    for _ in range(3):
        assert limiter.acquire("k") == 0
    assert limiter.acquire("k") > 0
    assert limiter.acquire("other") == 0
    now[0] += 61
    assert limiter.acquire("k") == 0


def test_rate_limiter_reset():
    limiter = LoginRateLimiter(max_attempts=1, window_seconds=60)
    assert limiter.acquire("k") == 0
    assert limiter.acquire("k") > 0
    limiter.reset("k")
    assert limiter.acquire("k") == 0


def test_rate_limiter_memory_is_bounded():
    now = [0.0]
    limiter = LoginRateLimiter(max_attempts=5, window_seconds=60, clock=lambda: now[0], max_keys=100)
    for index in range(1000):
        limiter.acquire(f"random-{index}@example.com")
    assert len(limiter) <= 100
    now[0] += 61
    limiter.acquire("late")
    assert len(limiter) <= 100


def test_business_timezone_setting():
    assert load_settings({}).business_timezone == "Asia/Ho_Chi_Minh"
    assert load_settings({"BUSINESS_TIMEZONE": "Europe/Paris"}).business_timezone == "Europe/Paris"
    with pytest.raises(RuntimeError, match="BUSINESS_TIMEZONE"):
        load_settings({"BUSINESS_TIMEZONE": "Mars/Olympus"})


def test_demo_role_passwords_are_read_per_role():
    settings = load_settings({"SEED_PASSWORD_VIEWER": "viewer-secret-123"})
    assert settings.demo_user_passwords == {"manager": "", "sales": "", "viewer": "viewer-secret-123"}


def test_timestamps_are_utc_and_dates_use_business_timezone(monkeypatch):
    from datetime import UTC, datetime

    from app import clock

    assert datetime.fromisoformat(clock.now_iso()).utcoffset().total_seconds() == 0
    # 20:00 UTC on Dec 31 is already Jan 1 in Vietnam.
    fixed = datetime(2026, 12, 31, 20, 0, tzinfo=UTC)

    class FrozenDateTime(datetime):
        @classmethod
        def now(cls, tz=None):
            return fixed.astimezone(tz) if tz else fixed.replace(tzinfo=None)

    monkeypatch.setattr(clock, "datetime", FrozenDateTime)
    assert clock.today().isoformat() == "2027-01-01"


def test_seed_requires_password_when_missing(monkeypatch):
    from dataclasses import replace

    from app import database, store
    from app.config import SETTINGS

    with database.session() as db:
        db.execute("DELETE FROM users")
    monkeypatch.setattr(store, "SETTINGS", replace(SETTINGS, seed_user_password=None))
    with pytest.raises(RuntimeError, match="SEED_USER_PASSWORD"):
        store.init_db()


def test_demo_roles_only_seeded_with_demo_data(monkeypatch):
    from dataclasses import replace

    from app import database, store
    from app.config import SETTINGS

    with database.session() as db:
        db.execute("DELETE FROM users")
    monkeypatch.setattr(store, "SETTINGS", replace(SETTINGS, seed_demo_data=False))
    store.init_db()
    assert store.get_user_by_email("admin@orbit.local")
    assert store.get_user_by_email("viewer@orbit.local") is None


def test_generated_seed_password_is_logged_once(monkeypatch, caplog):
    from dataclasses import replace

    from app import database, store
    from app.config import SETTINGS

    password = secrets.token_urlsafe(12)
    generated = replace(SETTINGS, seed_user_password=password, seed_password_generated=True)
    with database.session() as db:
        db.execute("DELETE FROM users")
    monkeypatch.setattr(store, "SETTINGS", generated)
    with caplog.at_level("WARNING", logger="orbit"):
        store.init_db()
        store.init_db()
    messages = [record.getMessage() for record in caplog.records if password in record.getMessage()]
    assert len(messages) == 1
    assert "admin@orbit.local" in messages[0]
