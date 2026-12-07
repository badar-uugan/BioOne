"""Forgot-password (self-verification) and own-profile editing.

- POST /api/auth/password/reset: no session. The person proves who they are with details only they should know:
  username or email, full name AND the phone number or student ID on the account. Same answer for every failure.
- GET/PUT /api/auth/profile: the signed-in user reads and edits ONLY their own account (the id comes from the
  session cookie, never from the request).
"""
import re

from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel, Field, field_validator
from sqlalchemy import text
from sqlalchemy.exc import IntegrityError

from .api import account_summary, client_ip, event, session_user_id
from .db import engine
from .security import hash_password, rate_limit

router = APIRouter(prefix="/api/auth")
AVATAR_MAX = 200_000
AVATAR_RE = re.compile(r"data:image/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+")


def norm_phone(value: str | None) -> str:
    return re.sub(r"[\s-]", "", value or "")


def norm_id(value: str | None) -> str:
    return re.sub(r"[\s-]", "", value or "").upper()


def norm_name(value: str | None) -> str:
    return " ".join((value or "").split()).casefold()


class ResetBody(BaseModel):
    login: str = Field(min_length=3, max_length=254)  # username or email
    full_name: str = Field(min_length=2, max_length=100)
    phone: str | None = Field(default=None, max_length=20)
    student_id: str | None = Field(default=None, max_length=32)
    new_password: str = Field(min_length=8, max_length=128)


@router.post("/password/reset")
def reset_password(body: ResetBody, request: Request):
    """Sets a new password when the details match. Signs the account out everywhere."""
    rate_limit("reset-ip:" + client_ip(request), 10, 900.0)
    key = body.login.strip().lower()
    rate_limit("reset-login:" + key, 5, 900.0)
    phone, student_id = norm_phone(body.phone), norm_id(body.student_id)
    if not phone and not student_id:
        raise HTTPException(422, "verification_required")
    with engine.begin() as conn:
        user = conn.execute(text(
            "select u.id, u.full_name, u.phone, u.status, p.student_id from core.users u "
            "left join b1attend.profiles p on p.user_id = u.id where u.email = :k or u.username = :k"), {"k": key}).first()
        # Every given detail must match, and at least one must exist on the account.
        ok = (user is not None and user.status != "suspended" and norm_name(user.full_name) == norm_name(body.full_name)
              and (bool(phone) or bool(student_id))
              and (not phone or (bool(user.phone) and norm_phone(user.phone) == phone))
              and (not student_id or (bool(user.student_id) and norm_id(user.student_id) == student_id)))
        if not ok:
            if user:
                event(conn, str(user.id), "password_reset", "failure")
            raise HTTPException(400, "verification_failed")
        uid = str(user.id)
        conn.execute(text("update core.users set password_hash = :h where id = :u"), {"h": hash_password(body.new_password), "u": uid})
        conn.execute(text("update core.sessions set revoked_at = now() where user_id = :u and revoked_at is null"), {"u": uid})
        event(conn, uid, "password_reset", "success")
    return {"ok": True}


def profile_of(conn, user_id: str) -> dict:
    summary = account_summary(conn, user_id)
    row = conn.execute(text("select phone, avatar from core.users where id = :u"), {"u": user_id}).one()
    return {"id": summary["id"], "username": summary["username"], "full_name": summary["full_name"], "email": summary["email"],
            "phone": row.phone, "avatar": row.avatar, "student": summary["student"], "services": summary["services"]}


@router.get("/profile")
def get_profile(request: Request):
    user_id = session_user_id(request)
    with engine.connect() as conn:
        return profile_of(conn, user_id)


class ProfileBody(BaseModel):
    full_name: str = Field(min_length=2, max_length=100)
    email: str | None = Field(default=None, max_length=254)
    phone: str | None = Field(default=None, max_length=20)
    avatar: str | None = None  # data URL, or null to remove
    student_id: str | None = Field(default=None, max_length=32)
    program: str | None = Field(default=None, min_length=2, max_length=80)

    @field_validator("email")
    @classmethod
    def email_shape(cls, v: str | None) -> str | None:
        v = (v or "").strip().lower()
        if not v:
            return None
        if not re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", v):
            raise ValueError("invalid email")
        return v

    @field_validator("phone")
    @classmethod
    def phone_shape(cls, v: str | None) -> str | None:
        v = norm_phone(v)
        if not v:
            return None
        if not re.fullmatch(r"\+?\d{6,15}", v):
            raise ValueError("invalid phone")
        return v

    @field_validator("avatar")
    @classmethod
    def avatar_shape(cls, v: str | None) -> str | None:
        if not v:
            return None
        if len(v) > AVATAR_MAX or not AVATAR_RE.fullmatch(v):
            raise ValueError("invalid avatar")
        return v

    @field_validator("student_id")
    @classmethod
    def student_id_shape(cls, v: str | None) -> str | None:
        v = norm_id(v)
        if not v:
            return None
        if not re.fullmatch(r"[A-Z0-9]{4,16}", v):
            raise ValueError("invalid student id")
        return v


@router.put("/profile")
def update_profile(body: ProfileBody, request: Request):
    """Replaces the editable fields of the SIGNED-IN account. Student ID and program only if it has a student profile."""
    user_id = session_user_id(request)
    rate_limit("profile:" + user_id, 20)
    try:
        with engine.begin() as conn:
            conn.execute(text("update core.users set full_name = :n, email = :e, phone = :p, avatar = :a where id = :u"),
                         {"n": body.full_name.strip(), "e": body.email, "p": body.phone, "a": body.avatar, "u": user_id})
            has_profile = conn.execute(text("select 1 from b1attend.profiles where user_id = :u"), {"u": user_id}).first()
            if has_profile and (body.student_id or body.program):
                conn.execute(text("update b1attend.profiles set student_id = coalesce(:s, student_id), program = coalesce(:g, program) "
                                  "where user_id = :u"), {"s": body.student_id, "g": body.program, "u": user_id})
            event(conn, user_id, "profile_update", "success")
            return profile_of(conn, user_id)
    except IntegrityError:
        # One generic answer for an email, phone or student ID that belongs to someone else.
        raise HTTPException(409, "account_unavailable")
