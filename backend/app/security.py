import time
from collections import defaultdict, deque

from argon2 import PasswordHasher
from argon2.exceptions import VerifyMismatchError
from fastapi import HTTPException, Request
from itsdangerous import BadSignature, SignatureExpired, URLSafeTimedSerializer

from .config import settings

COOKIE = "bioone_enroll"
COOKIE_MAX_AGE = 15 * 60

_hasher = PasswordHasher()
_signer = URLSafeTimedSerializer(settings.secret_key, salt="bioone-enroll")


def hash_password(password: str) -> str:
    return _hasher.hash(password)


def check_password(stored: str, password: str) -> bool:
    try:
        return _hasher.verify(stored, password)
    except VerifyMismatchError:
        return False


def issue_enroll_token(user_id: str) -> str:
    return _signer.dumps({"uid": user_id, "purpose": "enroll"})


def current_user_id(request: Request) -> str:
    """User id from the signed enrollment cookie. This is NOT a full login session."""
    token = request.cookies.get(COOKIE)
    if not token:
        raise HTTPException(401, "enrollment_session_required")
    try:
        data = _signer.loads(token, max_age=COOKIE_MAX_AGE)
    except (BadSignature, SignatureExpired):
        raise HTTPException(401, "enrollment_session_expired")
    if data.get("purpose") != "enroll":
        raise HTTPException(401, "enrollment_session_required")
    return data["uid"]


# A session id that was checked against core.sessions a moment ago is trusted for a few seconds, so a page that makes
# several API calls pays for one lookup, not one each. Anything that revokes sessions calls forget_sessions() (this
# process sees it at once; another process sees it within SESSION_CHECK_TTL).
SESSION_CHECK_TTL = 10.0
_session_seen: dict[str, float] = {}


def session_recently_checked(sid: str) -> bool:
    at = _session_seen.get(sid)
    return at is not None and time.monotonic() - at < SESSION_CHECK_TTL


def remember_session(sid: str) -> None:
    if len(_session_seen) > 5000:
        _session_seen.clear()
    _session_seen[sid] = time.monotonic()


def forget_sessions() -> None:
    _session_seen.clear()


_hits: dict[str, deque] = defaultdict(deque)


def rate_limit(key: str, limit: int, window: float = 60.0) -> None:
    """In-memory sliding window. Per process only; replace with a shared store in production."""
    now = time.monotonic()
    hits = _hits[key]
    while hits and now - hits[0] > window:
        hits.popleft()
    if len(hits) >= limit:
        raise HTTPException(429, "too_many_requests")
    hits.append(now)


# --- Login session (B1Pay / web sign-in) -------------------------------------------------
# Signed cookie that carries a core.sessions row id. Revoking or expiring that row ends the session.
SESSION_COOKIE = "bioone_session"
SESSION_MAX_AGE = 8 * 60 * 60
_session_signer = URLSafeTimedSerializer(settings.secret_key, salt="bioone-session")


def issue_session_token(session_id: str, user_id: str) -> str:
    return _session_signer.dumps({"sid": session_id, "uid": user_id, "purpose": "session"})


def read_session_token(request: Request) -> dict:
    """Signature and age check only; the caller must also check core.sessions."""
    token = request.cookies.get(SESSION_COOKIE)
    if not token:
        raise HTTPException(401, "login_required")
    try:
        data = _session_signer.loads(token, max_age=SESSION_MAX_AGE)
    except (BadSignature, SignatureExpired):
        raise HTTPException(401, "login_required")
    if data.get("purpose") != "session":
        raise HTTPException(401, "login_required")
    return data
