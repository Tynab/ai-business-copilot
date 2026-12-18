import threading
import time
from datetime import UTC, datetime, timedelta

import jwt
from fastapi import Cookie, Depends, HTTPException, status
from pwdlib import PasswordHash

from . import store
from .config import SETTINGS

COOKIE_NAME = "orbit_session"
JWT_ALGORITHM = "HS256"
password_hash = PasswordHash.recommended()
# Verified when an email is unknown so a login takes the same time either way.
_DUMMY_HASH = password_hash.hash("orbit-timing-guard")


def authenticate(email: str, password: str) -> dict | None:
    user = store.get_user_by_email(email)
    if not user:
        password_hash.verify(password, _DUMMY_HASH)
        return None
    if not password_hash.verify(password, user["password_hash"]) or not user["is_active"]:
        return None
    return user


def create_session_token(user: dict) -> str:
    now = datetime.now(UTC)
    return jwt.encode(
        {"sub": user["id"], "role": user["role"], "iat": now, "exp": now + timedelta(hours=SETTINGS.session_hours)},
        SETTINGS.jwt_secret,
        algorithm=JWT_ALGORITHM,
    )


def user_from_token(token: str | None) -> dict | None:
    if not token:
        return None
    try:
        payload = jwt.decode(token, SETTINGS.jwt_secret, algorithms=[JWT_ALGORITHM], options={"require": ["sub", "exp"]})
    except jwt.PyJWTError:
        return None
    user = store.get_user_by_id(str(payload.get("sub", "")))
    if not user or not user["is_active"]:
        return None
    return user


def public_user(user: dict) -> dict:
    return {"id": user["id"], "email": user["email"], "full_name": user["full_name"], "role": user["role"]}


def get_current_user(orbit_session: str | None = Cookie(default=None)) -> dict:
    user = user_from_token(orbit_session)
    if not user:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Authentication required")
    return user


def require_roles(*allowed_roles: str):
    def dependency(user: dict = Depends(get_current_user)) -> dict:
        if user["role"] not in allowed_roles:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Insufficient permission")
        return user

    return dependency


class LoginRateLimiter:
    """In-memory limiter: blocks a key (the login email) after repeated failures.

    It is per process, so with several workers each one counts separately.
    Use a shared store (e.g. Redis) when running more than one replica.
    """

    def __init__(self, max_attempts: int, window_seconds: int, clock=time.monotonic):
        self.max_attempts = max_attempts
        self.window_seconds = window_seconds
        self._clock = clock
        self._failures: dict[str, list[float]] = {}
        self._lock = threading.Lock()

    def _recent(self, key: str, now: float) -> list[float]:
        attempts = [t for t in self._failures.get(key, []) if now - t < self.window_seconds]
        if attempts:
            self._failures[key] = attempts
        else:
            self._failures.pop(key, None)
        return attempts

    def retry_after(self, key: str) -> int:
        """Seconds until the key may try again, or 0 when it is not blocked."""
        with self._lock:
            now = self._clock()
            attempts = self._recent(key, now)
            if len(attempts) < self.max_attempts:
                return 0
            return max(1, int(self.window_seconds - (now - attempts[0])) + 1)

    def register_failure(self, key: str) -> None:
        with self._lock:
            now = self._clock()
            self._recent(key, now)
            self._failures.setdefault(key, []).append(now)

    def reset(self, key: str | None = None) -> None:
        with self._lock:
            if key is None:
                self._failures.clear()
            else:
                self._failures.pop(key, None)


login_limiter = LoginRateLimiter(SETTINGS.login_max_attempts, SETTINGS.login_window_seconds)
