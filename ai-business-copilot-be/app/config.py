"""Application settings read from environment variables.

Settings are loaded once at import time (after ``load_dotenv``) so every
module sees the same values. ``load_settings`` accepts an explicit mapping
so the validation rules can be unit tested without touching ``os.environ``.
"""

import logging
import os
import secrets
from collections.abc import Mapping
from dataclasses import dataclass

from dotenv import load_dotenv

load_dotenv()

logger = logging.getLogger("orbit")

DEFAULT_OPENAI_MODEL = "gpt-5-mini"
PLACEHOLDER_SECRETS = {
    "",
    "change-this-in-production",
    "local-development-secret-change-me",
}
MIN_SECRET_LENGTH = 32


@dataclass(frozen=True)
class Settings:
    environment: str
    jwt_secret: str
    session_hours: int
    session_cookie_secure: bool
    frontend_origins: tuple[str, ...]
    openai_model: str
    openai_timeout_seconds: float
    seed_demo_data: bool
    seed_user_password: str | None
    seed_password_generated: bool
    login_max_attempts: int
    login_window_seconds: int

    @property
    def is_production(self) -> bool:
        return self.environment == "production"


def _as_bool(value: str | None, default: bool) -> bool:
    if value is None or not value.strip():
        return default
    return value.strip().lower() in {"1", "true", "yes", "on"}


def _as_int(values: Mapping[str, str], key: str, default: int, minimum: int = 1) -> int:
    raw = values.get(key, "").strip()
    if not raw:
        return default
    try:
        parsed = int(raw)
    except ValueError as exc:
        raise RuntimeError(f"{key} phải là một số nguyên") from exc
    if parsed < minimum:
        raise RuntimeError(f"{key} phải lớn hơn hoặc bằng {minimum}")
    return parsed


def load_settings(env: Mapping[str, str] | None = None) -> Settings:
    values = os.environ if env is None else env
    environment = values.get("APP_ENV", "development").strip().lower() or "development"
    production = environment == "production"

    jwt_secret = values.get("JWT_SECRET", "").strip()
    if jwt_secret in PLACEHOLDER_SECRETS or len(jwt_secret) < MIN_SECRET_LENGTH:
        if production:
            raise RuntimeError("JWT_SECRET phải được đặt (ít nhất 32 ký tự ngẫu nhiên) khi APP_ENV=production")
        if jwt_secret:
            logger.warning("JWT_SECRET quá ngắn hoặc là giá trị mẫu; dùng khoá ngẫu nhiên cho tiến trình này.")
        jwt_secret = secrets.token_urlsafe(48)

    seed_password = values.get("SEED_USER_PASSWORD", "").strip() or None
    seed_password_generated = False
    if seed_password is None and not production:
        # No password is ever hard-coded: in development a random one is made
        # and printed once when the demo accounts are created.
        seed_password = secrets.token_urlsafe(12)
        seed_password_generated = True

    origins = tuple(
        origin.strip().rstrip("/") for origin in values.get("FRONTEND_ORIGIN", "http://localhost:3000").split(",") if origin.strip()
    )

    timeout_raw = values.get("OPENAI_TIMEOUT_SECONDS", "").strip()
    try:
        openai_timeout = float(timeout_raw) if timeout_raw else 60.0
    except ValueError as exc:
        raise RuntimeError("OPENAI_TIMEOUT_SECONDS phải là một số") from exc

    return Settings(
        environment=environment,
        jwt_secret=jwt_secret,
        session_hours=_as_int(values, "SESSION_HOURS", 8),
        session_cookie_secure=_as_bool(values.get("SESSION_COOKIE_SECURE"), production),
        frontend_origins=origins or ("http://localhost:3000",),
        openai_model=values.get("OPENAI_MODEL", "").strip() or DEFAULT_OPENAI_MODEL,
        openai_timeout_seconds=openai_timeout,
        seed_demo_data=_as_bool(values.get("SEED_DEMO_DATA"), True),
        seed_user_password=seed_password,
        seed_password_generated=seed_password_generated,
        login_max_attempts=_as_int(values, "LOGIN_MAX_ATTEMPTS", 5),
        login_window_seconds=_as_int(values, "LOGIN_WINDOW_SECONDS", 15 * 60),
    )


SETTINGS = load_settings()
