"""Admin console API (/api/admin). Only accounts with core.users.role = 'admin' get in.

- Sign-in is its own endpoint and answers a non-admin exactly like a wrong password (no account enumeration).
- Every route re-checks the role in the database, so demoting an admin takes effect immediately.
- Admins can read and edit account details and enroll or revoke palm/face templates on a user's behalf. They never
  receive raw images or embedding vectors. Every mutation writes a core.security_events row naming the admin.
- This is a demo console: production would add MFA/passkeys for staff (see AGENTS.md section 12).
"""
import re
from typing import Literal
from uuid import UUID

from fastapi import APIRouter, HTTPException, Request, Response
from pydantic import BaseModel, Field, field_validator
from sqlalchemy import text
from sqlalchemy.exc import IntegrityError

from bioone_ai.face import infer as face_infer
from bioone_ai.palm import infer as palm_infer

from .api import _DUMMY_HASH, LoginBody, client_ip, event, session_user_id, store_palm_template
from .config import settings
from .db import engine
from .face import store_face_template
from .runtime_settings import PALM_KEYS, forget, palm_thresholds
from .security import forget_sessions, SESSION_COOKIE, SESSION_MAX_AGE, check_password, issue_session_token, rate_limit

router = APIRouter(prefix="/api/admin")
Modality = Literal["palm", "face"]


def admin_id(request: Request) -> str:
    user_id = session_user_id(request)
    with engine.connect() as conn:
        row = conn.execute(text("select role, status from core.users where id = :u"), {"u": user_id}).first()
    if not row or row.role != "admin" or row.status == "suspended":
        raise HTTPException(403, "admin_required")
    return user_id


def audit(conn, admin: str, action: str, target: str | None, detail: dict | None = None) -> None:
    event(conn, admin, "admin_" + action, "success", {"target": target, **(detail or {})})


@router.post("/login")
def admin_login(body: LoginBody, request: Request, response: Response):
    rate_limit("admin-login:" + client_ip(request), 8)
    key = body.login.strip().lower()
    rate_limit("login-acct:" + key, 10, 900.0)  # per account: the IP limit can be dodged with a fake X-Forwarded-For
    with engine.connect() as conn:
        row = conn.execute(text("select id, password_hash, status, role from core.users where email = :k or username = :k"),
                           {"k": key}).first()
    ok = check_password(row.password_hash if row else _DUMMY_HASH, body.password) and row is not None
    if not ok or row.status == "suspended" or row.role != "admin":
        if row:
            with engine.begin() as conn:
                event(conn, str(row.id), "admin_login", "failure")
        raise HTTPException(401, "bad_credentials")
    user_id = str(row.id)
    with engine.begin() as conn:
        session_id = str(conn.execute(text(
            "insert into core.sessions (user_id, expires_at) values (:u, now() + make_interval(secs => :t)) returning id"),
            {"u": user_id, "t": SESSION_MAX_AGE}).scalar_one())
        event(conn, user_id, "admin_login", "success")
        name = conn.execute(text("select full_name from core.users where id = :u"), {"u": user_id}).scalar_one()
    response.set_cookie(SESSION_COOKIE, issue_session_token(session_id, user_id), max_age=SESSION_MAX_AGE,
                        httponly=True, samesite="lax", secure=settings.cookie_secure)
    return {"id": user_id, "full_name": name, "role": "admin"}


@router.get("/me")
def admin_me(request: Request):
    user_id = admin_id(request)
    with engine.connect() as conn:
        row = conn.execute(text("select id, full_name, username from core.users where id = :u"), {"u": user_id}).one()
    return {"id": str(row.id), "full_name": row.full_name, "username": row.username, "role": "admin"}


@router.get("/overview")
def overview(request: Request):
    admin_id(request)
    with engine.connect() as conn:
        counts = conn.execute(text(
            "select (select count(*) from core.users) as users, "
            "(select count(*) from core.users where status = 'suspended') as suspended, "
            "(select count(*) from core.users where role = 'admin') as admins, "
            "(select count(distinct user_id) from core.biometric_templates where modality = 'palm' and state = 'active' and model_name = :pm) as palm, "
            "(select count(distinct user_id) from core.biometric_templates where modality = 'face' and state = 'active' and model_name = :fm) as face, "
            "(select count(*) from core.user_services where service_id = 'b1pay' and status = 'active') as pay, "
            "(select count(*) from core.user_services where service_id = 'b1attend' and status = 'active') as attend, "
            "(select count(*) from core.security_events where created_at > now() - interval '24 hours') as events_24h, "
            "(select count(*) from core.security_events where outcome = 'failure' and created_at > now() - interval '24 hours') as failures_24h, "
            # 7-day windows for the delta chips: this week against the week before. Real counts, never estimates.
            "(select count(*) from core.users where created_at > now() - interval '7 days') as users_7d, "
            "(select count(*) from core.users where created_at > now() - interval '14 days' and created_at <= now() - interval '7 days') as users_prev_7d, "
            "(select count(*) from core.security_events where event in ('palm_verify','face_verify','palm_identify','face_identify') "
            " and outcome = 'success' and created_at > now() - interval '7 days') as checks_ok_7d, "
            "(select count(*) from core.security_events where event in ('palm_verify','face_verify','palm_identify','face_identify') "
            " and created_at > now() - interval '7 days') as checks_7d, "
            "(select count(*) from core.security_events where event in ('palm_verify','face_verify','palm_identify','face_identify') "
            " and outcome = 'success' and created_at > now() - interval '14 days' and created_at <= now() - interval '7 days') as checks_ok_prev_7d, "
            "(select count(*) from core.security_events where event in ('palm_verify','face_verify','palm_identify','face_identify') "
            " and created_at > now() - interval '14 days' and created_at <= now() - interval '7 days') as checks_prev_7d"),
            {"pm": palm_infer.MODEL_NAME, "fm": face_infer.MODEL_NAME}).one()
    return dict(counts._mapping)


@router.get("/series")
def series(request: Request, days: int = 14):
    """Daily event counts (UTC days) for the overview chart: biometric checks split by outcome, plus sign-ups."""
    admin_id(request)
    days = max(7, min(days, 60))
    with engine.connect() as conn:
        rows = conn.execute(text(
            "with d as (select generate_series(date_trunc('day', now() at time zone 'utc') - make_interval(days => :n - 1), "
            "date_trunc('day', now() at time zone 'utc'), interval '1 day') as day) "
            "select to_char(d.day, 'YYYY-MM-DD') as day, "
            "count(e.id) filter (where e.event in ('palm_verify','face_verify','palm_identify','face_identify') and e.outcome = 'success') as ok, "
            "count(e.id) filter (where e.event in ('palm_verify','face_verify','palm_identify','face_identify') and e.outcome = 'failure') as failed, "
            "count(e.id) filter (where e.event = 'register') as signups "
            "from d left join core.security_events e on date_trunc('day', e.created_at at time zone 'utc') = d.day "
            "group by d.day order by d.day"), {"n": days}).all()
    return [{"day": r.day, "ok": r.ok, "failed": r.failed, "signups": r.signups} for r in rows]


@router.get("/users")
def list_users(request: Request, q: str = "", status: str = "", limit: int = 50, offset: int = 0):
    admin_id(request)
    limit = max(1, min(limit, 200))
    where, params = ["true"], {"lim": limit, "off": max(offset, 0), "pm": palm_infer.MODEL_NAME, "fm": face_infer.MODEL_NAME}
    if q.strip():
        where.append("(u.full_name ilike :q or u.username ilike :q or u.email ilike :q or u.phone ilike :q or p.student_id ilike :q)")
        params["q"] = f"%{q.strip()}%"
    if status in ("active", "pending", "suspended"):
        where.append("u.status = :st")
        params["st"] = status
    sql = ("select u.id, u.full_name, u.username, u.email, u.phone, u.status, u.role, u.created_at, "
           "p.university, p.student_id, "
           "coalesce((select array_agg(s.service_id order by s.service_id) from core.user_services s "
           "where s.user_id = u.id and s.status = 'active'), '{}') as services, "
           "exists (select 1 from core.biometric_templates t where t.user_id = u.id and t.modality = 'palm' "
           "and t.state = 'active' and t.model_name = :pm) as palm_enrolled, "
           "exists (select 1 from core.biometric_templates t where t.user_id = u.id and t.modality = 'face' "
           "and t.state = 'active' and t.model_name = :fm) as face_enrolled "
           "from core.users u left join b1attend.profiles p on p.user_id = u.id where " + " and ".join(where) +
           " order by u.created_at desc limit :lim offset :off")
    with engine.connect() as conn:
        rows = conn.execute(text(sql), params).all()
        total = conn.execute(text("select count(*) from core.users u left join b1attend.profiles p on p.user_id = u.id where "
                                  + " and ".join(where)), params).scalar_one()
    return {"total": total, "users": [
        {"id": str(r.id), "full_name": r.full_name, "username": r.username, "email": r.email, "phone": r.phone,
         "status": r.status, "role": r.role, "created_at": r.created_at.isoformat(), "services": list(r.services),
         "university": r.university, "student_id": r.student_id,
         "palm_enrolled": r.palm_enrolled, "face_enrolled": r.face_enrolled} for r in rows]}


def user_detail(conn, user_id: str) -> dict:
    user = conn.execute(text("select id, full_name, username, email, phone, status, role, created_at "
                             "from core.users where id = :u"), {"u": user_id}).first()
    if not user:
        raise HTTPException(404, "user_not_found")
    profile = conn.execute(text("select university, student_id, program from b1attend.profiles where user_id = :u"),
                           {"u": user_id}).first()
    services = [r[0] for r in conn.execute(text(
        "select service_id from core.user_services where user_id = :u and status = 'active' order by 1"), {"u": user_id})]
    templates = conn.execute(text(  # metadata only: never the vector or the samples
        "select modality, model_name, model_version, quality, created_at, (samples is not null) as has_samples "
        "from core.biometric_templates where user_id = :u and state = 'active' order by created_at desc"), {"u": user_id}).all()
    consents = conn.execute(text(
        "select service_id, modality, status, granted_at from core.biometric_consents where user_id = :u "
        "order by granted_at desc"), {"u": user_id}).all()
    events = conn.execute(text(
        "select event, outcome, detail, created_at from core.security_events where user_id = :u "
        "order by created_at desc limit 25"), {"u": user_id}).all()
    return {
        "id": str(user.id), "full_name": user.full_name, "username": user.username, "email": user.email,
        "phone": user.phone, "status": user.status, "role": user.role, "created_at": user.created_at.isoformat(),
        "services": services,
        "student": dict(profile._mapping) if profile else None,
        "templates": [{"modality": t.modality, "model": t.model_name, "version": t.model_version,
                       "quality": round(t.quality, 3) if t.quality is not None else None,
                       "enrolled_at": t.created_at.isoformat(), "best_of_samples": bool(t.has_samples)} for t in templates],
        "consents": [{"service": c.service_id, "modality": c.modality, "status": c.status,
                      "at": c.granted_at.isoformat()} for c in consents],
        "events": [{"event": e.event, "outcome": e.outcome, "detail": e.detail, "at": e.created_at.isoformat()} for e in events],
    }


@router.get("/users/{user_id}")
def get_user(user_id: UUID, request: Request):
    admin_id(request)
    with engine.connect() as conn:
        return user_detail(conn, str(user_id))


class StudentPatch(BaseModel):
    university: Literal["num", "ufe", "muls", "must"]
    student_id: str
    program: str = Field(min_length=2, max_length=80)

    @field_validator("student_id")
    @classmethod
    def shape(cls, v: str) -> str:
        v = re.sub(r"[\s-]", "", v).upper()
        if not re.fullmatch(r"[A-Z0-9]{4,16}", v):
            raise ValueError("invalid student id")
        return v


class UserPatch(BaseModel):
    full_name: str | None = Field(default=None, min_length=2, max_length=100)
    email: str | None = Field(default=None, max_length=254)
    phone: str | None = Field(default=None, max_length=20)
    status: Literal["active", "suspended"] | None = None
    student: StudentPatch | None = None

    @field_validator("email")
    @classmethod
    def email_shape(cls, v):
        if v is None:
            return None
        v = v.strip().lower()
        if v and not re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", v):
            raise ValueError("invalid email")
        return v

    @field_validator("phone")
    @classmethod
    def phone_shape(cls, v):
        if v is None:
            return None
        v = re.sub(r"[\s-]", "", v)
        if v and not re.fullmatch(r"\+?\d{6,15}", v):
            raise ValueError("invalid phone")
        return v


@router.patch("/users/{user_id}")
def patch_user(user_id: UUID, body: UserPatch, request: Request):
    admin = admin_id(request)
    target = str(user_id)
    fields = body.model_dump(exclude_unset=True)
    if target == admin and fields.get("status") == "suspended":
        raise HTTPException(409, "cannot_suspend_self")
    changed = []
    try:
        with engine.begin() as conn:
            if not conn.execute(text("select 1 from core.users where id = :u"), {"u": target}).first():
                raise HTTPException(404, "user_not_found")
            for column in ("full_name", "email", "phone", "status"):
                if column in fields:
                    value = fields[column]
                    if column in ("email", "phone") and value == "":
                        value = None  # empty clears the optional contact
                    conn.execute(text(f"update core.users set {column} = :v where id = :u"), {"v": value, "u": target})
                    changed.append(column)
            if fields.get("status") == "suspended":  # suspension ends every open session immediately
                conn.execute(text("update core.sessions set revoked_at = now() where user_id = :u and revoked_at is null"),
                             {"u": target})
                forget_sessions()
            if body.student is not None:
                conn.execute(text(
                    "insert into b1attend.profiles (user_id, university, student_id, program) values (:u, :un, :s, :p) "
                    "on conflict (user_id) do update set university = :un, student_id = :s, program = :p"),
                    {"u": target, "un": body.student.university, "s": body.student.student_id,
                     "p": body.student.program.strip()})
                changed.append("student")
            audit(conn, admin, "user_update", target, {"fields": changed})
            return user_detail(conn, target)
    except IntegrityError:
        raise HTTPException(409, "value_already_used")


class EnrollForUser(BaseModel):
    samples: list[str] = Field(min_length=3, max_length=12)
    consent_confirmed: bool  # the admin states the person agreed, in person, to this modality being enrolled


@router.post("/users/{user_id}/biometric/{modality}")
def enroll_for_user(user_id: UUID, modality: Modality, body: EnrollForUser, request: Request):
    admin = admin_id(request)
    target = str(user_id)
    rate_limit("admin-enroll:" + admin, 20)
    if not body.consent_confirmed:
        raise HTTPException(422, "consent_required")
    if modality == "face" and not 3 <= len(body.samples) <= 6:
        raise HTTPException(422, "invalid_sample")
    with engine.begin() as conn:
        if not conn.execute(text("select 1 from core.users where id = :u"), {"u": target}).first():
            raise HTTPException(404, "user_not_found")
        services = [r[0] for r in conn.execute(text(
            "select service_id from core.user_services where user_id = :u and status = 'active'"), {"u": target})]
        if not services:  # nothing to consent to yet: fall back to the services the user registered for
            services = [r[0] for r in conn.execute(text(
                "select distinct service_id from core.biometric_consents where user_id = :u"), {"u": target})]
        if not services:
            raise HTTPException(409, "no_service")
        for service in services:  # consent the admin confirmed in person; fill only what is missing
            conn.execute(text(
                "insert into core.biometric_consents (user_id, service_id, modality, consent_version, status) "
                "select :u, :s, :m, :v, 'granted' where not exists (select 1 from core.biometric_consents c "
                "where c.user_id = :u and c.service_id = :s and c.modality = :m and c.status = 'granted')"),
                {"u": target, "s": service, "m": modality, "v": settings.consent_version})
    if modality == "palm":
        result = store_palm_template(target, body.samples, actor=admin)
    else:
        result = store_face_template(target, body.samples, actor=admin)
    with engine.begin() as conn:
        audit(conn, admin, "biometric_enroll", target, {"modality": modality})
    return result


@router.delete("/users/{user_id}/biometric/{modality}")
def revoke_for_user(user_id: UUID, modality: Modality, request: Request):
    admin = admin_id(request)
    target = str(user_id)
    with engine.begin() as conn:
        conn.execute(text("update core.biometric_templates set state = 'revoked' "
                          "where user_id = :u and modality = :m and state = 'active'"), {"u": target, "m": modality})
        audit(conn, admin, "biometric_revoke", target, {"modality": modality})
    return {"ok": True}


@router.get("/events")
def list_events(request: Request, outcome: str = "", name: str = "", limit: int = 100):
    admin_id(request)
    where, params = ["true"], {"lim": max(1, min(limit, 300))}
    if outcome in ("success", "failure"):
        where.append("e.outcome = :o")
        params["o"] = outcome
    if name.strip():
        where.append("e.event = :n")
        params["n"] = name.strip()
    with engine.connect() as conn:
        rows = conn.execute(text(
            "select e.id, e.event, e.outcome, e.detail, e.created_at, u.username, u.full_name "
            "from core.security_events e left join core.users u on u.id = e.user_id where " + " and ".join(where) +
            " order by e.created_at desc limit :lim"), params).all()
    return [{"id": r.id, "event": r.event, "outcome": r.outcome, "detail": r.detail, "at": r.created_at.isoformat(),
             "username": r.username, "full_name": r.full_name} for r in rows]


@router.get("/palm-scores")
def palm_scores(request: Request):
    """Recent 1:1 palm scores, split into matched/rejected, so the thresholds can be judged against webcam data."""
    admin_id(request)
    with engine.connect() as conn:
        rows = conn.execute(text(
            "select outcome, (detail->>'score')::float as score from core.security_events "
            "where event = 'palm_verify' and detail ? 'score' order by created_at desc limit 500")).all()
    def stats(values):
        values = sorted(values)
        return {"n": len(values), "min": values[0], "median": values[len(values) // 2], "max": values[-1]} if values else {"n": 0}
    return {"success": stats([r.score for r in rows if r.outcome == "success"]),
            "failure": stats([r.score for r in rows if r.outcome == "failure"]),
            "scores": [{"outcome": r.outcome, "score": round(r.score, 4)} for r in rows[:200]]}


@router.get("/settings")
def get_settings(request: Request):
    admin_id(request)
    with engine.connect() as conn:
        rows = {r.key: r.value for r in conn.execute(text("select key, value from core.app_settings"))}
    return {"overrides": {k: float(rows[k]) for k in PALM_KEYS if k in rows},
            "effective": {"mean": palm_thresholds(False), "best_of_samples": palm_thresholds(True)},
            "defaults": {"mean": [palm_infer.VERIFY_THRESHOLD, palm_infer.IDENTIFY_THRESHOLD],
                         "best_of_samples": [palm_infer.VERIFY_THRESHOLD_MAX, palm_infer.IDENTIFY_THRESHOLD_MAX]}}


class SettingsPatch(BaseModel):
    # null clears the override. Range guard: a threshold outside it would accept nearly anyone or nobody.
    palm_verify_threshold: float | None = Field(default=None, ge=0.4, le=0.95)
    palm_identify_threshold: float | None = Field(default=None, ge=0.4, le=0.95)


@router.put("/settings")
def put_settings(body: SettingsPatch, request: Request):
    admin = admin_id(request)
    with engine.begin() as conn:
        for key in PALM_KEYS:
            if key not in body.model_fields_set:
                continue
            value = getattr(body, key)
            if value is None:
                conn.execute(text("delete from core.app_settings where key = :k"), {"k": key})
            else:
                conn.execute(text(
                    "insert into core.app_settings (key, value, updated_by) values (:k, :v, :u) "
                    "on conflict (key) do update set value = :v, updated_by = :u, updated_at = now()"),
                    {"k": key, "v": str(value), "u": admin})
        audit(conn, admin, "settings_update", None, {k: getattr(body, k) for k in body.model_fields_set})
    forget()
    return get_settings(request)
