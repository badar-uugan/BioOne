import base64
import json
import re
from datetime import date, timedelta
from typing import Literal
from uuid import UUID

import numpy as np
from fastapi import APIRouter, HTTPException, Request, Response
from pydantic import BaseModel, Field, field_validator
from sqlalchemy import text
from sqlalchemy.exc import IntegrityError

from bioone_ai.face import infer as face_infer
from bioone_ai.palm import infer

from .config import settings
from .db import engine
from .runtime_settings import palm_thresholds
from .security import (forget_sessions, remember_session, session_recently_checked, COOKIE, COOKIE_MAX_AGE, SESSION_COOKIE, SESSION_MAX_AGE, check_password,
                       current_user_id, hash_password, issue_enroll_token, issue_session_token,
                       rate_limit, read_session_token)

router = APIRouter(prefix="/api")
ROI_BYTES = 96 * 96
Service = Literal["b1pay", "b1attend"]


class AttendProfile(BaseModel):
    university: Literal["num", "ufe", "muls", "must"]
    student_id: str
    program: str = Field(min_length=2, max_length=80)

    @field_validator("student_id")
    @classmethod
    def student_id_shape(cls, v: str) -> str:
        # Each university's exact format is checked in the browser (account/universities.ts); this is the outer bound.
        v = re.sub(r"[\s-]", "", v).upper()
        if not re.fullmatch(r"[A-Z0-9]{4,16}", v):
            raise ValueError("invalid student id")
        return v


def easy_pin(pin: str) -> bool:
    """1111, 1234, 4321 and the like."""
    return len(set(pin)) == 1 or pin in "0123456789" or pin in "9876543210"


class RegisterBody(BaseModel):
    full_name: str = Field(min_length=2, max_length=100)
    # Not asked at registration for now. Kept optional so they can come back without a schema change.
    email: str | None = Field(default=None, max_length=254)
    phone: str | None = Field(default=None, max_length=20)
    username: str
    password: str = Field(min_length=8, max_length=128)
    services: list[Service] = Field(min_length=1)
    palm_consent: bool
    face_consent: bool = False
    pin: str | None = None  # B1Pay: 4 digits, asked at the POS for large payments
    b1attend: AttendProfile | None = None
    # B1Pass and B1Care memberships; both run on B1Pay's palm/face consent, so B1Pay must be chosen too.
    extras: list[Literal["b1pass", "b1care"]] = []
    # B1Care: optional starting health profile (date of birth, sex, blood type); the rest is filled in later in the portal
    b1care_birth_date: date | None = None
    b1care_sex: Literal["male", "female", "unspecified"] | None = None
    b1care_blood_type: Literal["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"] | None = None

    @field_validator("b1care_birth_date")
    @classmethod
    def birth_in_range(cls, v: date | None) -> date | None:
        if v is not None and not (date(1900, 1, 1) <= v <= date.today()):
            raise ValueError("birth_date_out_of_range")
        return v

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
        v = re.sub(r"[\s-]", "", v or "")
        if not v:
            return None
        if not re.fullmatch(r"\+?\d{6,15}", v):
            raise ValueError("invalid phone")
        return v

    @field_validator("pin")
    @classmethod
    def pin_shape(cls, v: str | None) -> str | None:
        if v is None:
            return None
        if not re.fullmatch(r"\d{4}", v):
            raise ValueError("pin must be 4 digits")
        if easy_pin(v):
            raise ValueError("pin too easy")
        return v

    @field_validator("username")
    @classmethod
    def username_shape(cls, v: str) -> str:
        v = v.strip().lower()
        if not re.fullmatch(r"[a-z0-9_.]{3,32}", v):
            raise ValueError("invalid username")
        return v


class EnrollBody(BaseModel):
    samples: list[str] = Field(min_length=3, max_length=12)


class VerifyBody(BaseModel):
    sample: str


def decode_roi(encoded: str) -> np.ndarray:
    try:
        raw = base64.b64decode(encoded, validate=True)
    except ValueError:
        raise HTTPException(422, "invalid_sample")
    if len(raw) != ROI_BYTES:
        raise HTTPException(422, "invalid_sample")
    return np.frombuffer(raw, dtype=np.uint8).reshape(96, 96)


def event(conn, user_id: str, name: str, outcome: str, detail: dict | None = None) -> None:
    conn.execute(text("insert into core.security_events (user_id, event, outcome, detail) "
                      "values (:u, :e, :o, cast(:d as jsonb))"),
                 {"u": user_id, "e": name, "o": outcome, "d": json.dumps(detail or {})})


@router.post("/auth/register", status_code=201)
def register(body: RegisterBody, request: Request, response: Response):
    rate_limit("register:" + (request.client.host if request.client else "?"), 10)
    if not body.palm_consent:
        raise HTTPException(422, "palm_consent_required")
    services = sorted(set(body.services))
    if "b1pay" in services and not body.pin:
        raise HTTPException(422, "pin_required")
    if "b1attend" in services and not body.b1attend:
        raise HTTPException(422, "student_profile_required")
    extras = sorted(set(body.extras))
    if extras and "b1pay" not in services:
        raise HTTPException(422, "b1pay_required")
    try:
        with engine.begin() as conn:
            user_id = str(conn.execute(text(
                "insert into core.users (full_name, phone, email, username, password_hash) "
                "values (:n, :p, :e, :u, :h) returning id"),
                {"n": body.full_name.strip(), "p": body.phone, "e": body.email, "u": body.username,
                 "h": hash_password(body.password)}).scalar_one())
            for service in services:
                conn.execute(text(
                    "insert into core.biometric_consents (user_id, service_id, modality, consent_version, status) "
                    "values (:u, :s, 'palm', :v, 'granted')"),
                    {"u": user_id, "s": service, "v": settings.consent_version})
            if body.face_consent:
                for service in services:
                    conn.execute(text(
                        "insert into core.biometric_consents (user_id, service_id, modality, consent_version, status) "
                        "values (:u, :s, 'face', :v, 'granted')"),
                        {"u": user_id, "s": service, "v": settings.consent_version})
            if "b1pay" in services:
                ensure_wallet(conn, user_id)
                conn.execute(text("update b1pay.payment_security set pin_hash = :h, updated_at = now() where user_id = :u"),
                             {"h": hash_password(body.pin), "u": user_id})
            if "b1attend" in services:
                profile = body.b1attend
                conn.execute(text("insert into b1attend.profiles (user_id, university, student_id, program) "
                                  "values (:u, :un, :s, :p)"),
                             {"u": user_id, "un": profile.university, "s": profile.student_id, "p": profile.program.strip()})
            for extra in extras:
                conn.execute(text("insert into core.user_services (user_id, service_id) values (:u, :s) on conflict do nothing"),
                             {"u": user_id, "s": extra})
            save_care_profile(conn, user_id, body.b1care_birth_date, body.b1care_sex, body.b1care_blood_type)
            event(conn, user_id, "register", "success", {"services": services, "extras": extras})
    except IntegrityError:
        # One generic answer for username, email, phone or student ID clashes.
        raise HTTPException(409, "account_unavailable")
    response.set_cookie(COOKIE, issue_enroll_token(user_id), max_age=COOKIE_MAX_AGE, httponly=True,
                        samesite="lax", secure=settings.cookie_secure)
    return {"user_id": user_id, "services": services, "contact_verified": False}


def save_care_profile(conn, user_id: str, birth_date, sex, blood_type) -> None:
    """Optional starting health profile: only the columns that were actually given, so nothing is invented."""
    care = {k: v for k, v in {"birth_date": birth_date, "sex": sex, "blood_type": blood_type}.items() if v}
    if care:
        cols = ", ".join(care)
        conn.execute(text(f"insert into b1care.patient_profiles (user_id, {cols}) values (:u, {', '.join(':' + k for k in care)}) "
                          f"on conflict (user_id) do update set {', '.join(f'{k} = excluded.{k}' for k in care)}"), {"u": user_id, **care})


# A person may replace each biometric template once a day. The hour right after the account is made is free,
# so a failed first registration can be repeated.
CHANGE_COOLDOWN = "24 hours"
SETUP_GRACE = "1 hour"


def biometric_next_change(conn, user_id: str, modality: str):
    """When the active template of this modality may be replaced again, or None when it may be replaced now."""
    return conn.execute(text(
        "select t.created_at + interval '" + CHANGE_COOLDOWN + "' from core.biometric_templates t join core.users u on u.id = t.user_id "
        "where t.user_id = :u and t.modality = :m and t.state = 'active' "
        "and now() - u.created_at > interval '" + SETUP_GRACE + "' and now() - t.created_at < interval '" + CHANGE_COOLDOWN + "'"),
        {"u": user_id, "m": modality}).scalar()


def biometric_updated_at(conn, user_id: str, modality: str):
    return conn.execute(text("select max(created_at) from core.biometric_templates where user_id = :u and modality = :m and state = 'active'"),
                        {"u": user_id, "m": modality}).scalar()


def ensure_change_allowed(user_id: str, modality: str) -> None:
    with engine.connect() as conn:
        if biometric_next_change(conn, user_id, modality):
            raise HTTPException(429, "biometric_change_limit")


def ensure_wallet(conn, user_id: str) -> None:
    """Demo wallet with the configured fictional starting balance, created once when B1Pay is activated."""
    created = conn.execute(text(
        "insert into b1pay.wallets (user_id, balance) values (:u, :b) on conflict do nothing returning id"),
        {"u": user_id, "b": settings.demo_starting_balance}).first()
    conn.execute(text("insert into b1pay.payment_security (user_id) values (:u) on conflict do nothing"), {"u": user_id})
    if created and settings.demo_starting_balance:
        conn.execute(text("insert into b1pay.transactions (user_id, wallet_id, transaction_type, amount, balance_after, "
                          "idempotency_key, authentication_method, completed_at) "
                          "values (:u, :w, 'topup', :a, :a, 'welcome', 'system', now())"),
                     {"u": user_id, "w": str(created.id), "a": settings.demo_starting_balance})


def usable_rois(samples: list[str]) -> tuple[list[np.ndarray], str | None]:
    """Decode samples and keep those that pass the quality gate. Second value is the first failure reason, if any."""
    rois = [decode_roi(s) for s in samples]
    checked = [(r, infer.quality(r)) for r in rois]
    good = [r for r, (ok, _) in checked if ok]
    reason = next((why for _, (ok, why) in checked if not ok), None)
    return good, reason


def store_palm_template(user_id: str, samples: list[str], actor: str | None = None) -> dict:
    """Quality gate, consistency check and storage of a new palm template (replaces the active one).
    `actor` is set when an admin enrolls on someone's behalf; it goes into the audit event."""
    if actor is None:
        ensure_change_allowed(user_id, "palm")
    good, _ = usable_rois(samples)
    if len(good) < 3:
        raise HTTPException(422, "poor_quality")
    vectors = infer.embed(np.stack(good))
    enrolled = infer.template(vectors)
    # Samples are taken at several hand positions, so compare each with the mean template instead of with each other.
    if float((vectors @ enrolled).min()) < infer.ENROLL_CONSISTENCY:
        raise HTTPException(422, "inconsistent_samples")
    with engine.begin() as conn:
        services = [r[0] for r in conn.execute(text(
            "select service_id from core.biometric_consents "
            "where user_id = :u and modality = 'palm' and status = 'granted'"), {"u": user_id})]
        if not services:
            raise HTTPException(403, "palm_consent_required")
        conn.execute(text("update core.biometric_templates set state = 'revoked' "
                          "where user_id = :u and modality = 'palm' and state = 'active'"), {"u": user_id})
        conn.execute(text(
            "insert into core.biometric_templates (user_id, modality, model_name, model_version, embedding, quality, samples) "
            "values (:u, 'palm', :n, :v, cast(:e as real[]), :q, cast(:s as jsonb))"),
            {"u": user_id, "n": infer.MODEL_NAME, "v": infer.MODEL_VERSION, "e": enrolled.astype(float).tolist(),
             "q": float((vectors @ enrolled).min()), "s": json.dumps(infer.pack_vectors(vectors))})
        for service in services:
            conn.execute(text("insert into core.user_services (user_id, service_id) values (:u, :s) "
                              "on conflict do nothing"), {"u": user_id, "s": service})
        if "b1pay" in services:
            ensure_wallet(conn, user_id)
        event(conn, user_id, "palm_enroll", "success",
              {"samples": len(good), "model_version": infer.MODEL_VERSION, **({"by_admin": actor} if actor else {})})
    return {"enrolled": True, "services": sorted(services), "samples_used": len(good),
            "model_version": infer.MODEL_VERSION}


@router.post("/biometric/palm/enroll")
def enroll_palm(body: EnrollBody, request: Request):
    user_id = current_user_id(request)
    rate_limit("enroll:" + user_id, 10)
    return store_palm_template(user_id, body.samples)


@router.post("/biometric/palm/verify")
def verify_palm(body: VerifyBody, request: Request):
    """1:1 verification against the enrolled palm of the signed-in (enrollment-cookie) user."""
    user_id = current_user_id(request)
    rate_limit("verify:" + user_id, 10)
    roi = decode_roi(body.sample)
    ok, why = infer.quality(roi)
    if not ok:
        raise HTTPException(422, f"poor_quality")
    with engine.connect() as conn:
        row = conn.execute(text(
            "select embedding, samples from core.biometric_templates "
            "where user_id = :u and modality = 'palm' and state = 'active' and model_name = :m"),
            {"u": user_id, "m": infer.MODEL_NAME}).first()
    if row is None:
        raise HTTPException(409, "not_enrolled")
    similarity, used_samples = infer.best_score(infer.embed(roi[None])[0], np.asarray(row.embedding, dtype=np.float32),
                                                infer.unpack_vectors(row.samples))
    threshold = palm_thresholds(used_samples)[0]
    matched = similarity >= threshold
    with engine.begin() as conn:
        event(conn, user_id, "palm_verify", "success" if matched else "failure",
              {"score": similarity, "threshold": threshold, "best_of_samples": used_samples})
    return {"matched": bool(matched), "score": round(similarity, 4), "threshold": threshold,
            "decision_model": infer.MODEL_NAME, "model_version": infer.MODEL_VERSION, "demo": True,
            "note": "Thresholds were calibrated on Tongji ROI images, not webcam captures."}


# --- Sign-in (used by B1Pay) ---------------------------------------------------------------

class LoginBody(BaseModel):
    login: str = Field(min_length=3, max_length=254)  # email or username
    password: str = Field(min_length=1, max_length=128)


# Verified against when the login is unknown, so both cases take about the same time.
_DUMMY_HASH = hash_password("not-a-real-password")


def client_ip(request: Request) -> str:
    return request.client.host if request.client else "?"


def account_summary(conn, user_id: str) -> dict:
    """The whole account in ONE round trip (the hosted database is ~0.35 s away per query)."""
    row = conn.execute(text(
        "select u.id, u.full_name, u.email, u.username, u.role, u.avatar, "
        "  coalesce((select array_agg(s.service_id order by s.service_id) from core.user_services s "
        "            where s.user_id = u.id and s.status = 'active'), '{}') as services, "
        "  exists (select 1 from core.biometric_templates t where t.user_id = u.id and t.modality = 'palm' "
        "          and t.state = 'active' and t.model_name = :pm) as palm, "
        "  exists (select 1 from core.biometric_templates t where t.user_id = u.id and t.modality = 'face' "
        "          and t.state = 'active' and t.model_name = :fm) as face, "
        "  (select max(t.created_at) from core.biometric_templates t where t.user_id = u.id and t.modality = 'palm' and t.state = 'active') as palm_at, "
        "  (select max(t.created_at) from core.biometric_templates t where t.user_id = u.id and t.modality = 'face' and t.state = 'active') as face_at, "
        "  now() - u.created_at > interval '" + SETUP_GRACE + "' as past_grace, now() as db_now, "
        "  p.university, p.student_id, p.program "
        "from core.users u left join b1attend.profiles p on p.user_id = u.id where u.id = :u"),
        {"u": user_id, "pm": infer.MODEL_NAME, "fm": face_infer.MODEL_NAME}).one()
    updated = {"palm": row.palm_at, "face": row.face_at}
    next_change = {}
    for m, at in updated.items():  # same rule as biometric_next_change, from the values already read
        until = at + timedelta(hours=24) if at and row.past_grace and row.db_now - at < timedelta(hours=24) else None
        next_change[m] = until
    return {"id": str(row.id), "full_name": row.full_name, "email": row.email, "username": row.username, "role": row.role, "avatar": row.avatar,
            "services": list(row.services), "palm_enrolled": bool(row.palm), "face_enrolled": bool(row.face),
            "biometric_next_change": {m: v.isoformat() if v else None for m, v in next_change.items()},
            "biometric_updated_at": {m: v.isoformat() if v else None for m, v in updated.items()},
            "student": {"university": row.university, "student_id": row.student_id, "program": row.program}
            if row.university is not None or row.student_id is not None else None}


def session_user_id(request: Request) -> str:
    data = read_session_token(request)
    if session_recently_checked(data["sid"]):
        return data["uid"]
    with engine.connect() as conn:
        alive = conn.execute(text(
            "select 1 from core.sessions where id = :s and user_id = :u and revoked_at is null and expires_at > now()"),
            {"s": data["sid"], "u": data["uid"]}).first()
    if not alive:
        raise HTTPException(401, "login_required")
    remember_session(data["sid"])
    return data["uid"]


@router.post("/auth/login")
def login(body: LoginBody, request: Request, response: Response):
    rate_limit("login:" + client_ip(request), 10)
    key = body.login.strip().lower()
    # Per account, not per IP: X-Forwarded-For is client-written behind the proxy, so the IP limit alone can be dodged.
    rate_limit("login-acct:" + key, 10, 900.0)
    with engine.connect() as conn:
        row = conn.execute(text("select id, password_hash, status from core.users where email = :k or username = :k"),
                           {"k": key}).first()
    ok = check_password(row.password_hash if row else _DUMMY_HASH, body.password) and row is not None
    if not ok or row.status == "suspended":
        if row:
            with engine.begin() as conn:
                event(conn, str(row.id), "login", "failure")
        # One answer for unknown login, wrong password and suspended account.
        raise HTTPException(401, "bad_credentials")
    user_id = str(row.id)
    with engine.begin() as conn:
        session_id = str(conn.execute(text(
            "insert into core.sessions (user_id, expires_at) values (:u, now() + make_interval(secs => :t)) returning id"),
            {"u": user_id, "t": SESSION_MAX_AGE}).scalar_one())
        event(conn, user_id, "login", "success")
        summary = account_summary(conn, user_id)
    response.set_cookie(SESSION_COOKIE, issue_session_token(session_id, user_id), max_age=SESSION_MAX_AGE,
                        httponly=True, samesite="lax", secure=settings.cookie_secure)
    return summary


@router.get("/auth/me")
def me(request: Request):
    user_id = session_user_id(request)
    with engine.connect() as conn:
        return account_summary(conn, user_id)


class ReauthBody(BaseModel):
    password: str = Field(min_length=1, max_length=128)


@router.post("/auth/enroll-session")
def enroll_session(body: ReauthBody, request: Request, response: Response):
    """Signed-in user re-enters the password to get a short enrollment cookie, so they can add or replace
    their palm/face templates later (the cookie from /auth/register lasts 15 minutes only).
    Consent rows are not created here: enrollment still needs the consent given at registration."""
    user_id = session_user_id(request)
    rate_limit("reauth:" + user_id, 5)
    with engine.connect() as conn:
        row = conn.execute(text("select password_hash, status from core.users where id = :u"), {"u": user_id}).one()
    ok = check_password(row.password_hash, body.password) and row.status != "suspended"
    with engine.begin() as conn:
        event(conn, user_id, "enroll_reauth", "success" if ok else "failure")
    if not ok:
        raise HTTPException(401, "bad_credentials")
    response.set_cookie(COOKIE, issue_enroll_token(user_id), max_age=COOKIE_MAX_AGE, httponly=True,
                        samesite="lax", secure=settings.cookie_secure)
    return {"ok": True}


class PasswordBody(BaseModel):
    current: str = Field(min_length=1, max_length=128)
    new: str = Field(min_length=8, max_length=128)


@router.post("/auth/password")
def change_password(body: PasswordBody, request: Request):
    """Signed-in user changes the password. Needs the current one; every other session is signed out."""
    data = read_session_token(request)
    user_id = session_user_id(request)
    rate_limit("password:" + user_id, 5)
    with engine.begin() as conn:
        old = conn.execute(text("select password_hash from core.users where id = :u"), {"u": user_id}).scalar_one()
        if not check_password(old, body.current):
            event(conn, user_id, "password_change", "failure")
            raise HTTPException(401, "bad_credentials")
        conn.execute(text("update core.users set password_hash = :h where id = :u"), {"h": hash_password(body.new), "u": user_id})
        conn.execute(text("update core.sessions set revoked_at = now() where user_id = :u and id <> :s and revoked_at is null"),
                     {"u": user_id, "s": data["sid"]})
        event(conn, user_id, "password_change", "success")
    forget_sessions()
    return {"ok": True}


@router.post("/auth/logout")
def logout(request: Request, response: Response):
    try:
        data = read_session_token(request)
    except HTTPException:
        data = None
    if data:
        with engine.begin() as conn:
            conn.execute(text("update core.sessions set revoked_at = now() where id = :s and revoked_at is null"),
                         {"s": data["sid"]})
    forget_sessions()
    response.delete_cookie(SESSION_COOKIE)
    return {"ok": True}


@router.delete("/auth/account")
def delete_account(request: Request, response: Response):
    """Permanently erase the signed-in account. Sessions, memberships, consents, palm/face templates and the demo
    wallet cascade (see migrations 0001-0003); security events and payment sessions keep no user reference."""
    user_id = session_user_id(request)
    rate_limit("delete:" + user_id, 5)
    with engine.begin() as conn:
        conn.execute(text("delete from core.users where id = :u"), {"u": user_id})
    response.delete_cookie(SESSION_COOKIE)
    return {"ok": True}


# --- 1:N palm identification for the B1Pay POS and the B1Attend classroom terminal -------------------

class IdentifyBody(BaseModel):
    samples: list[str] = Field(min_length=1, max_length=3)
    service: Service = "b1pay"
    # Optional gallery restriction, e.g. the B1Attend classroom terminal sends the class roster's user ids
    # so a student is only searched among classmates (smaller gallery, fewer look-alike matches).
    candidates: list[UUID] | None = Field(default=None, max_length=500)


def mask_name(full_name: str) -> str:
    parts = full_name.split()  # same shape as maskName() in the B1Pay frontend
    if len(parts) >= 2:
        return f"{parts[0][:1]}. {parts[-1][:3]}***"
    return f"{full_name.strip()[:3]}***"


def eligible_gallery(conn, modality: str, model_name: str, service: str, candidates=None) -> list:
    """Active templates of users who joined `service`, are not suspended and consented to `modality` for it."""
    return conn.execute(text(
        "select t.user_id, u.full_name, t.embedding, t.samples from core.biometric_templates t "
        "join core.users u on u.id = t.user_id and u.status <> 'suspended' "
        "join core.user_services s on s.user_id = t.user_id and s.service_id = :svc and s.status = 'active' "
        "where t.modality = :mod and t.state = 'active' and t.model_name = :m "
        "and exists (select 1 from core.biometric_consents c where c.user_id = t.user_id "
        "and c.service_id = :svc and c.modality = :mod and c.status = 'granted')"
        + (" and t.user_id = any(cast(:ids as uuid[]))" if candidates is not None else "")),
        {"svc": service, "mod": modality, "m": model_name,
         **({"ids": [str(c) for c in candidates]} if candidates is not None else {})}).all()


def rank(probe: np.ndarray, rows: list) -> list[tuple[float, object]]:
    """Vectorised cosine search: one matrix-vector product over the whole eligible gallery, best first."""
    if not rows:
        return []
    gallery = np.asarray([r.embedding for r in rows], dtype=np.float32)
    scores = gallery @ probe
    order = np.argsort(-scores)
    return [(float(scores[i]), rows[i]) for i in order]


def palm_search(samples: list[str], service: str, candidates=None) -> dict:
    """Quality gate, then 1:N identification. Returns a result dict; raises HTTPException only for bad input."""
    good, reason = usable_rois(samples)
    if not good:
        raise HTTPException(422, "poor_quality")
    probe = infer.template(infer.embed(np.stack(good)))
    with engine.connect() as conn:
        rows = eligible_gallery(conn, "palm", infer.MODEL_NAME, service, candidates)
    # One score per user: the best of the mean template and that user's enrollment samples (older templates: mean only).
    limits = {flag: palm_thresholds(flag)[1] for flag in (True, False)}  # read once: each call is a database round trip
    scored = []
    for row in rows:
        value, used = infer.best_score(probe, np.asarray(row.embedding, dtype=np.float32), infer.unpack_vectors(row.samples))
        scored.append((value, row, limits[bool(used)]))
    scored.sort(key=lambda item: item[0] - item[2], reverse=True)  # closest to (or furthest over) its own threshold first
    best = scored[0] if scored else None
    runner_up = max((v for v, _, _ in scored[1:]), default=0.0)
    threshold = best[2] if best else palm_thresholds(False)[1]
    matched = bool(best and best[0] >= threshold and best[0] - runner_up >= infer.IDENTIFY_MARGIN)
    return {"matched": matched, "best": (best[0], best[1]) if best else None, "gallery_size": len(scored),
            "runner_up": runner_up, "threshold": threshold, "margin": infer.IDENTIFY_MARGIN}


@router.post("/biometric/palm/identify")
def identify_palm(body: IdentifyBody, request: Request):
    """Searches every active palm template of users who joined `service` and consented to palm for it.

    No login: a terminal calls this. Set TERMINAL_KEY to require an X-Terminal-Key header.
    B1Pay payments do NOT use this endpoint: they go through /api/payments/*, which keeps the result on the server.
    """
    if settings.terminal_key and request.headers.get("x-terminal-key") != settings.terminal_key:
        raise HTTPException(401, "terminal_key_required")
    rate_limit("identify:" + client_ip(request), 30)
    found = palm_search(body.samples, body.service, body.candidates)
    best = found["best"]
    result = {"matched": found["matched"], "gallery_size": found["gallery_size"],
              "runner_up": round(found["runner_up"], 4), "threshold": found["threshold"], "margin": found["margin"],
              "decision_model": infer.MODEL_NAME, "model_version": infer.MODEL_VERSION, "demo": True,
              "note": "Thresholds were calibrated on Tongji ROI images, not webcam captures."}
    with engine.begin() as conn:
        if found["matched"]:
            user_id = str(best[1].user_id)
            event(conn, user_id, "palm_identify", "success", {"score": best[0], "gallery": found["gallery_size"]})
            return {**result, "user_id": user_id, "display_name": mask_name(best[1].full_name), "score": round(best[0], 4)}
        conn.execute(text("insert into core.security_events (event, outcome, detail) values "
                          "('palm_identify', 'failure', cast(:d as jsonb))"),
                     {"d": json.dumps({"best": best[0] if best else None, "gallery": found["gallery_size"]})})
    return {**result, "reason": "no_match", "score": round(best[0], 4) if best else None}
