import base64
import re
from typing import Literal
from uuid import UUID

import numpy as np
from fastapi import APIRouter, HTTPException, Request, Response
from pydantic import BaseModel, Field, field_validator
from sqlalchemy import text
from sqlalchemy.exc import IntegrityError

from bioone_ai.palm import infer

from .config import settings
from .db import engine
from .security import (COOKIE, COOKIE_MAX_AGE, SESSION_COOKIE, SESSION_MAX_AGE, check_password,
                       current_user_id, hash_password, issue_enroll_token, issue_session_token,
                       rate_limit, read_session_token)

router = APIRouter(prefix="/api")
ROI_BYTES = 96 * 96
MODEL_NAME_CNN, MODEL_NAME_HOG = "palm-siamese-cnn", "palm-hog-lr"
Service = Literal["b1pay", "b1id"]


class RegisterBody(BaseModel):
    full_name: str = Field(min_length=2, max_length=100)
    email: str = Field(max_length=254)
    phone: str = Field(min_length=6, max_length=20)
    username: str
    password: str = Field(min_length=8, max_length=128)
    services: list[Service] = Field(min_length=1)
    palm_consent: bool
    face_consent: bool = False

    @field_validator("email")
    @classmethod
    def email_shape(cls, v: str) -> str:
        v = v.strip().lower()
        if not re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", v):
            raise ValueError("invalid email")
        return v

    @field_validator("phone")
    @classmethod
    def phone_shape(cls, v: str) -> str:
        v = re.sub(r"[\s-]", "", v)
        if not re.fullmatch(r"\+?\d{6,15}", v):
            raise ValueError("invalid phone")
        return v

    @field_validator("username")
    @classmethod
    def username_shape(cls, v: str) -> str:
        v = v.strip().lower()
        if not re.fullmatch(r"[a-z0-9_.]{3,32}", v):
            raise ValueError("invalid username")
        return v


class EnrollBody(BaseModel):
    samples: list[str] = Field(min_length=3, max_length=6)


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


def load_models():
    try:
        return infer.load_models()
    except infer.PalmModelUnavailable:
        # Fail closed: never fake a recognition result.
        raise HTTPException(503, "palm_model_unavailable")


def event(conn, user_id: str, name: str, outcome: str, detail: dict | None = None) -> None:
    conn.execute(text("insert into core.security_events (user_id, event, outcome, detail) "
                      "values (:u, :e, :o, cast(:d as jsonb))"),
                 {"u": user_id, "e": name, "o": outcome, "d": __import__("json").dumps(detail or {})})


@router.post("/auth/register", status_code=201)
def register(body: RegisterBody, request: Request, response: Response):
    rate_limit("register:" + (request.client.host if request.client else "?"), 10)
    if not body.palm_consent:
        raise HTTPException(422, "palm_consent_required")
    services = sorted(set(body.services))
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
            event(conn, user_id, "register", "success", {"services": services})
    except IntegrityError:
        # One generic answer for email, phone or username clashes.
        raise HTTPException(409, "account_unavailable")
    response.set_cookie(COOKIE, issue_enroll_token(user_id), max_age=COOKIE_MAX_AGE, httponly=True,
                        samesite="lax", secure=settings.cookie_secure)
    return {"user_id": user_id, "services": services, "contact_verified": False}


@router.post("/biometric/palm/enroll")
def enroll_palm(body: EnrollBody, request: Request):
    user_id = current_user_id(request)
    rate_limit("enroll:" + user_id, 10)
    rois = [decode_roi(s) for s in body.samples]
    good = [r for r in rois if infer.quality(r)[0]]
    if len(good) < 3:
        raise HTTPException(422, "poor_quality")
    models = load_models()
    cnn, hogs = infer.embed(np.stack(good), models)
    similarity = cnn @ cnn.T
    if float(similarity.min()) < 0.5:
        raise HTTPException(422, "inconsistent_samples")
    cnn_template = cnn.mean(axis=0)
    cnn_template /= np.linalg.norm(cnn_template)
    hog_template = hogs.mean(axis=0)
    with engine.begin() as conn:
        services = [r[0] for r in conn.execute(text(
            "select service_id from core.biometric_consents "
            "where user_id = :u and modality = 'palm' and status = 'granted'"), {"u": user_id})]
        if not services:
            raise HTTPException(403, "palm_consent_required")
        conn.execute(text("update core.biometric_templates set state = 'revoked' "
                          "where user_id = :u and modality = 'palm' and state = 'active'"), {"u": user_id})
        for name, vector in ((MODEL_NAME_CNN, cnn_template), (MODEL_NAME_HOG, hog_template)):
            conn.execute(text(
                "insert into core.biometric_templates (user_id, modality, model_name, model_version, embedding, quality) "
                "values (:u, 'palm', :n, :v, cast(:e as real[]), :q)"),
                {"u": user_id, "n": name, "v": models.version, "e": vector.astype(float).tolist(),
                 "q": float(similarity.min())})
        for service in services:
            conn.execute(text("insert into core.user_services (user_id, service_id) values (:u, :s) "
                              "on conflict do nothing"), {"u": user_id, "s": service})
        event(conn, user_id, "palm_enroll", "success", {"samples": len(good), "model_version": models.version})
    return {"enrolled": True, "services": sorted(services), "samples_used": len(good),
            "model_version": models.version}


@router.post("/biometric/palm/verify")
def verify_palm(body: VerifyBody, request: Request):
    user_id = current_user_id(request)
    rate_limit("verify:" + user_id, 10)
    roi = decode_roi(body.sample)
    if not infer.quality(roi)[0]:
        raise HTTPException(422, "poor_quality")
    models = load_models()
    with engine.connect() as conn:
        rows = conn.execute(text(
            "select model_name, embedding from core.biometric_templates "
            "where user_id = :u and modality = 'palm' and state = 'active'"), {"u": user_id}).all()
    templates = {name: np.asarray(vector, dtype=np.float32) for name, vector in rows}
    if MODEL_NAME_CNN not in templates or MODEL_NAME_HOG not in templates:
        raise HTTPException(409, "not_enrolled")
    cnn, hogs = infer.embed(roi[None], models)
    scores = {"hog": infer.hog_score(hogs[0], templates[MODEL_NAME_HOG], models),
              "cnn": infer.cnn_score(cnn[0], templates[MODEL_NAME_CNN])}
    # HOG + logistic regression is the decision model: it was clearly the better of the two on Tongji.
    matched = scores["hog"] >= models.hog_threshold
    with engine.begin() as conn:
        event(conn, user_id, "palm_verify", "success" if matched else "failure", {"scores": scores})
    return {"matched": bool(matched), "scores": scores,
            "thresholds": {"hog": models.hog_threshold, "cnn": models.cnn_threshold},
            "decision_model": "hog-lr", "model_version": models.version,
            "demo": True,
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
    user = conn.execute(text("select id, full_name, email, username from core.users where id = :u"),
                        {"u": user_id}).one()
    services = [r[0] for r in conn.execute(text(
        "select service_id from core.user_services where user_id = :u and status = 'active' order by service_id"),
        {"u": user_id})]
    palm = conn.execute(text("select exists (select 1 from core.biometric_templates "
                             "where user_id = :u and modality = 'palm' and state = 'active')"), {"u": user_id}).scalar_one()
    face = conn.execute(text("select exists (select 1 from core.biometric_templates "
                             "where user_id = :u and modality = 'face' and state = 'active')"), {"u": user_id}).scalar_one()
    return {"id": str(user.id), "full_name": user.full_name, "email": user.email, "username": user.username,
            "services": services, "palm_enrolled": bool(palm), "face_enrolled": bool(face)}


def session_user_id(request: Request) -> str:
    data = read_session_token(request)
    with engine.connect() as conn:
        alive = conn.execute(text(
            "select 1 from core.sessions where id = :s and user_id = :u and revoked_at is null and expires_at > now()"),
            {"s": data["sid"], "u": data["uid"]}).first()
    if not alive:
        raise HTTPException(401, "login_required")
    return data["uid"]


@router.post("/auth/login")
def login(body: LoginBody, request: Request, response: Response):
    rate_limit("login:" + client_ip(request), 10)
    key = body.login.strip().lower()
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
    response.delete_cookie(SESSION_COOKIE)
    return {"ok": True}


# --- 1:N palm identification for the B1Pay demo POS ---------------------------------------

IDENTIFY_MARGIN = 0.05  # GUESS: best score must beat the runner-up by this much, to avoid look-alike matches


class IdentifyBody(BaseModel):
    samples: list[str] = Field(min_length=1, max_length=3)
    service: Service = "b1pay"
    # Optional gallery restriction, e.g. the B1ID classroom terminal sends the class roster's user ids
    # so a student is only searched among classmates (smaller gallery, fewer look-alike matches).
    candidates: list[UUID] | None = Field(default=None, max_length=500)


def mask_name(full_name: str) -> str:
    parts = full_name.split()  # same shape as maskName() in the B1Pay frontend
    if len(parts) >= 2:
        return f"{parts[0][:1]}. {parts[-1][:3]}***"
    return f"{full_name.strip()[:3]}***"


@router.post("/biometric/palm/identify")
def identify_palm(body: IdentifyBody, request: Request):
    """Searches every active palm template of users who joined `service` and consented to palm for it.

    No login: the POS terminal calls this. Set TERMINAL_KEY to require an X-Terminal-Key header.
    Returns a masked name and the user id; the demo POS uses the id to debit the demo wallet.
    """
    if settings.terminal_key and request.headers.get("x-terminal-key") != settings.terminal_key:
        raise HTTPException(401, "terminal_key_required")
    rate_limit("identify:" + client_ip(request), 30)
    rois = [decode_roi(s) for s in body.samples]
    good = [r for r in rois if infer.quality(r)[0]]
    if not good:
        raise HTTPException(422, "poor_quality")
    models = load_models()
    _, hogs = infer.embed(np.stack(good), models)
    probe = hogs.mean(axis=0)
    with engine.connect() as conn:
        rows = conn.execute(text(
            "select t.user_id, u.full_name, t.embedding from core.biometric_templates t "
            "join core.users u on u.id = t.user_id and u.status <> 'suspended' "
            "join core.user_services s on s.user_id = t.user_id and s.service_id = :svc and s.status = 'active' "
            "where t.modality = 'palm' and t.state = 'active' and t.model_name = :m "
            "and exists (select 1 from core.biometric_consents c where c.user_id = t.user_id "
            "and c.service_id = :svc and c.modality = 'palm' and c.status = 'granted')"
            + (" and t.user_id = any(cast(:ids as uuid[]))" if body.candidates is not None else "")),
            {"svc": body.service, "m": MODEL_NAME_HOG,
             **({"ids": [str(c) for c in body.candidates]} if body.candidates is not None else {})}).all()
    scored = sorted(((infer.hog_score(probe, np.asarray(r.embedding, dtype=np.float32), models), r) for r in rows),
                    key=lambda pair: pair[0], reverse=True)
    best = scored[0] if scored else None
    runner_up = scored[1][0] if len(scored) > 1 else 0.0
    matched = bool(best and best[0] >= models.hog_threshold and best[0] - runner_up >= IDENTIFY_MARGIN)
    result = {"matched": matched, "gallery_size": len(scored), "runner_up": round(runner_up, 4),
              "threshold": models.hog_threshold, "margin": IDENTIFY_MARGIN, "decision_model": "hog-lr",
              "model_version": models.version, "demo": True,
              "note": "Thresholds were calibrated on Tongji ROI images, not webcam captures."}
    with engine.begin() as conn:
        if matched:
            user_id = str(best[1].user_id)
            event(conn, user_id, "palm_identify", "success", {"score": best[0], "gallery": len(scored)})
            return {**result, "user_id": user_id, "display_name": mask_name(best[1].full_name), "score": round(best[0], 4)}
        conn.execute(text("insert into core.security_events (event, outcome, detail) values "
                          "('palm_identify', 'failure', cast(:d as jsonb))"),
                     {"d": __import__("json").dumps({"best": best[0] if best else None, "gallery": len(scored)})})
    return {**result, "reason": "no_match", "score": round(best[0], 4) if best else None}

