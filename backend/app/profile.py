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

from datetime import date
from typing import Literal

from .api import (AttendProfile, account_summary, client_ip, easy_pin, ensure_wallet, event, save_care_profile,
                  session_user_id)
from .config import settings
from .db import engine
from .security import check_password, forget_sessions, hash_password, rate_limit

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
    if not settings.password_reset_enabled:
        raise HTTPException(503, "reset_disabled")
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
    forget_sessions()
    return {"ok": True}


def profile_of(conn, user_id: str) -> dict:
    summary = account_summary(conn, user_id)
    row = conn.execute(text("select phone, avatar from core.users where id = :u"), {"u": user_id}).one()
    return {"id": summary["id"], "username": summary["username"], "full_name": summary["full_name"], "email": summary["email"],
            "phone": row.phone, "avatar": row.avatar, "student": summary["student"], "services": summary["services"],
            "palm_enrolled": summary["palm_enrolled"], "face_enrolled": summary["face_enrolled"],
            "biometric_next_change": summary["biometric_next_change"], "biometric_updated_at": summary["biometric_updated_at"]}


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


class ActivateBody(BaseModel):
    service: Literal["b1pay", "b1attend", "b1pass", "b1care"]
    password: str = Field(min_length=1, max_length=128)  # re-entered: a new membership is a sensitive change
    consent: bool = False  # B1Pay and B1Attend: use of the palm and face templates, for that service only
    pin: str | None = None  # B1Pay
    b1attend: AttendProfile | None = None
    b1care_birth_date: date | None = None
    b1care_sex: Literal["male", "female", "unspecified"] | None = None
    b1care_blood_type: Literal["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"] | None = None

    @field_validator("b1care_birth_date")
    @classmethod
    def birth_in_range(cls, v: date | None) -> date | None:
        if v is not None and not (date(1900, 1, 1) <= v <= date.today()):
            raise ValueError("birth_date_out_of_range")
        return v


@router.post("/services", status_code=201)
def activate_service(body: ActivateBody, request: Request):
    """Adds one service to the SIGNED-IN account later on: password again, only the fields that service still needs,
    and its own consent. Never creates a second account. B1Pass and B1Care need B1Pay (they run on its consent)."""
    user_id = session_user_id(request)
    rate_limit("activate:" + user_id, 10)
    with engine.connect() as conn:
        user = conn.execute(text("select password_hash, status from core.users where id = :u"), {"u": user_id}).one()
    if not check_password(user.password_hash, body.password) or user.status == "suspended":
        with engine.begin() as conn:
            event(conn, user_id, "service_activate", "failure", {"service": body.service})
        raise HTTPException(401, "bad_credentials")
    service = body.service
    try:
        with engine.begin() as conn:
            active = {r[0] for r in conn.execute(text("select service_id from core.user_services where user_id = :u and status = 'active'"), {"u": user_id})}
            if service in active:
                raise HTTPException(409, "already_active")
            if service in ("b1pass", "b1care") and "b1pay" not in active:
                raise HTTPException(409, "b1pay_required")
            if service in ("b1pay", "b1attend"):
                if not body.consent:
                    raise HTTPException(422, "palm_consent_required")
                for modality in ("palm", "face"):
                    conn.execute(text(
                        "insert into core.biometric_consents (user_id, service_id, modality, consent_version, status) "
                        "select :u, :s, :m, :v, 'granted' where not exists (select 1 from core.biometric_consents "
                        "where user_id = :u and service_id = :s and modality = :m and status = 'granted')"),
                        {"u": user_id, "s": service, "m": modality, "v": settings.consent_version})
            if service == "b1pay":
                if not body.pin or len(body.pin) != 4 or not body.pin.isdigit() or easy_pin(body.pin):
                    raise HTTPException(422, "pin_required")
                ensure_wallet(conn, user_id)
                conn.execute(text("update b1pay.payment_security set pin_hash = :h, updated_at = now() where user_id = :u"),
                             {"h": hash_password(body.pin), "u": user_id})
            if service == "b1attend":
                if not body.b1attend:
                    raise HTTPException(422, "student_profile_required")
                if conn.execute(text("select 1 from b1attend.profiles where user_id = :u"), {"u": user_id}).first():
                    raise HTTPException(409, "already_active")
                p = body.b1attend
                conn.execute(text("insert into b1attend.profiles (user_id, university, student_id, program) values (:u, :un, :s, :p)"),
                             {"u": user_id, "un": p.university, "s": p.student_id, "p": p.program.strip()})
            if service == "b1care":
                save_care_profile(conn, user_id, body.b1care_birth_date, body.b1care_sex, body.b1care_blood_type)
            conn.execute(text("insert into core.user_services (user_id, service_id, status) values (:u, :s, 'active') "
                              "on conflict (user_id, service_id) do update set status = 'active', activated_at = now()"),
                         {"u": user_id, "s": service})
            event(conn, user_id, "service_activate", "success", {"service": service})
            return profile_of(conn, user_id)
    except IntegrityError:
        raise HTTPException(409, "account_unavailable")  # e.g. the student ID already belongs to someone else
