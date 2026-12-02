import base64
import re
from typing import Literal

import numpy as np
from fastapi import APIRouter, HTTPException, Request, Response
from pydantic import BaseModel, Field, field_validator
from sqlalchemy import text
from sqlalchemy.exc import IntegrityError

from bioone_ai.palm import infer

from .config import settings
from .db import engine
from .security import (COOKIE, COOKIE_MAX_AGE, current_user_id, hash_password, issue_enroll_token,
                       rate_limit)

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
