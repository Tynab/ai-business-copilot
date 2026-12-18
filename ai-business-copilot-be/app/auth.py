import secrets
import threading
import time
from collections import OrderedDict
from datetime import UTC, datetime, timedelta

import jwt
from fastapi import Cookie, Depends, HTTPException, status
from pwdlib import PasswordHash

from . import store
from .config import SETTINGS

COOKIE_NAME = "orbit_session"
DEVICE_COOKIE_NAME = "orbit_device"
DEVICE_COOKIE_DAYS = 30
JWT_ALGORITHM = "HS256"
password_hash = PasswordHash.recommended()
# Verified when an email is unknown so a login takes the same time either way.
_DUMMY_HASH = password_hash.hash("orbit-timing-guard")
# Each Argon2 hash or verify uses about 64 MiB. Capping how many run at once keeps
# a burst of logins from exhausting memory; extra requests wait their turn.
_HASH_SLOTS = threading.BoundedSemaphore(4)


def verify_password(password: str, hashed: str) -> bool:
    with _HASH_SLOTS:
        return password_hash.verify(password, hashed)


def hash_password(password: str) -> str:
    with _HASH_SLOTS:
        return password_hash.hash(password)


def authenticate(email: str, password: str) -> dict | None:
    user = store.get_user_by_email(email)
    if not user:
        verify_password(password, _DUMMY_HASH)
        return None
    if not verify_password(password, user["password_hash"]) or not user["is_active"]:
        return None
    return user


def create_device_token(email: str) -> str:
    """Long-lived marker that this browser has signed in to this account before.

    Failed logins from such a browser are counted apart from everyone else's,
    so an attacker hammering a known email cannot lock its owner out.
    """
    now = datetime.now(UTC)
    return jwt.encode(
        {
            "typ": "device",
            "sub": email.strip().lower(),
            "jti": secrets.token_urlsafe(16),
            "iat": now,
            "exp": now + timedelta(days=DEVICE_COOKIE_DAYS),
        },
        SETTINGS.jwt_secret,
        algorithm=JWT_ALGORITHM,
    )


def device_id(token: str | None, email: str) -> str | None:
    if not token:
        return None
    try:
        payload = jwt.decode(token, SETTINGS.jwt_secret, algorithms=[JWT_ALGORITHM], options={"require": ["sub", "exp", "jti"]})
    except jwt.PyJWTError:
        return None
    if payload.get("typ") != "device" or payload.get("sub") != email.strip().lower():
        return None
    return str(payload["jti"])


def login_limiter_key(email: str, device_token: str | None) -> str:
    normalized = email.strip().lower()
    device = device_id(device_token, normalized)
    return f"{normalized}|device:{device}" if device else normalized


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
    """In-memory sliding-window limiter for login attempts.

    ``acquire`` checks and counts an attempt in one locked step, so parallel
    requests cannot all slip past the check before any failure is recorded.
    A successful login clears the key. Keys are bounded so random emails
    cannot grow memory without limit.

    It is per process, so with several workers each one counts separately.
    Use a shared store (e.g. Redis) when running more than one replica.
    """

    def __init__(self, max_attempts: int, window_seconds: int, clock=time.monotonic, max_keys: int = 10_000):
        self.max_attempts = max_attempts
        self.window_seconds = window_seconds
        self.max_keys = max_keys
        self._clock = clock
        self._attempts: OrderedDict[str, list[float]] = OrderedDict()
        self._lock = threading.Lock()

    def _recent(self, key: str, now: float) -> list[float]:
        attempts = [t for t in self._attempts.get(key, []) if now - t < self.window_seconds]
        if attempts:
            self._attempts[key] = attempts
        else:
            self._attempts.pop(key, None)
        return attempts

    def _evict(self, now: float) -> None:
        if len(self._attempts) <= self.max_keys:
            return
        for key in list(self._attempts):
            self._recent(key, now)
        while len(self._attempts) > self.max_keys:
            self._attempts.popitem(last=False)

    def acquire(self, key: str) -> int:
        """Count an attempt for ``key``. Returns 0 if allowed, else seconds to wait."""
        with self._lock:
            now = self._clock()
            attempts = self._recent(key, now)
            if len(attempts) >= self.max_attempts:
                return max(1, int(self.window_seconds - (now - attempts[0])) + 1)
            self._attempts[key] = [*attempts, now]
            self._attempts.move_to_end(key)
            self._evict(now)
            return 0

    def reset(self, key: str | None = None) -> None:
        with self._lock:
            if key is None:
                self._attempts.clear()
            else:
                self._attempts.pop(key, None)

    def __len__(self) -> int:
        return len(self._attempts)


login_limiter = LoginRateLimiter(SETTINGS.login_max_attempts, SETTINGS.login_window_seconds)
