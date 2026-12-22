"""Face enrollment, 1:1 verification and 1:N identification (YuNet detection + SFace embeddings).

Samples are base64 JPEG frames, long side <= 640 px, straight from the camera. The server detects, quality-checks,
aligns and embeds. Raw frames are decoded in memory and never stored: only the averaged embedding template is.
Failure reasons are returned as the HTTP detail (no_face, multiple_faces, face_too_small, too_dark, too_bright,
blurry, spoof_suspected) so the terminal can tell the customer how to retry. Every frame also passes the
MiniFASNet liveness check (bioone_ai.face.liveness) before it is embedded.
"""
import base64
import json
from uuid import UUID

import numpy as np
from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel, Field
from sqlalchemy import text

from bioone_ai.face import infer, liveness

from .api import Service, client_ip, eligible_gallery, ensure_change_allowed, event, mask_name, rank
from .config import settings
from .db import engine
from .security import current_user_id, rate_limit

router = APIRouter(prefix="/api/biometric/face")
MAX_B64 = 900_000  # a 640 px JPEG is ~50-150 KB; this caps abuse, not normal use
NOTE = "The 1:1 threshold was calibrated on LFW web photos, not webcam captures."


class FaceEnrollBody(BaseModel):
    samples: list[str] = Field(min_length=3, max_length=6)


class FaceVerifyBody(BaseModel):
    sample: str = Field(max_length=MAX_B64)


class FaceIdentifyBody(BaseModel):
    samples: list[str] = Field(min_length=1, max_length=3)
    service: Service = "b1attend"
    candidates: list[UUID] | None = Field(default=None, max_length=500)


def face_verify_threshold() -> float:
    return settings.face_verify_threshold if settings.face_verify_threshold is not None else infer.VERIFY_THRESHOLD


def face_liveness_threshold() -> float:
    return settings.face_liveness_threshold if settings.face_liveness_threshold is not None else liveness.REAL_THRESHOLD


def load_model() -> infer.FaceModel:
    try:
        return infer.load_model()
    except infer.FaceModelUnavailable:
        raise HTTPException(503, "face_model_unavailable")  # fail closed: never fake a recognition result


def frame_vector(encoded: str, model: infer.FaceModel) -> np.ndarray:
    """One frame -> L2-normalised embedding, or HTTP 422 with the reason the customer should retry."""
    if len(encoded) > MAX_B64:
        raise HTTPException(422, "invalid_sample")
    try:
        image = infer.decode(base64.b64decode(encoded, validate=True))
    except ValueError:
        raise HTTPException(422, "invalid_sample")
    result = infer.assess(image, model)
    if not result.ok:
        raise HTTPException(422, result.reason)
    threshold = face_liveness_threshold()
    if threshold > 0:  # 0 switches the check off (tests on web photos, or a camera that fails it)
        try:
            live = liveness.real_score(image, result.face)
        except liveness.LivenessModelUnavailable:
            raise HTTPException(503, "liveness_model_unavailable")  # fail closed: never skip the check silently
        if live < threshold:
            raise HTTPException(422, "spoof_suspected")
    return infer.embed(image, result.face, model)


def verify_user_face(user_id: str, encoded: str) -> tuple[bool, float]:
    """1:1: compare one frame only with this user's enrolled face. Raises 409 not_enrolled, 422 for a bad frame."""
    model = load_model()
    vector = frame_vector(encoded, model)
    with engine.connect() as conn:
        row = conn.execute(text(
            "select embedding from core.biometric_templates "
            "where user_id = :u and modality = 'face' and state = 'active' and model_name = :m"),
            {"u": user_id, "m": infer.MODEL_NAME}).first()
    if row is None:
        raise HTTPException(409, "not_enrolled")
    similarity = infer.score(vector, np.asarray(row.embedding, dtype=np.float32))
    return similarity >= face_verify_threshold(), similarity


def store_face_template(user_id: str, samples: list[str], actor: str | None = None) -> dict:
    """Embed, check consistency and store a new face template (replaces the active one). `actor`: admin id, for the audit."""
    if actor is None:
        ensure_change_allowed(user_id, "face")
    model = load_model()
    # Enrollment is the reference for every later payment: one unusable frame rejects the whole attempt.
    vectors = np.stack([frame_vector(s, model) for s in samples])
    similarity = vectors @ vectors.T
    if float(similarity.min()) < infer.ENROLL_CONSISTENCY:
        raise HTTPException(422, "inconsistent_samples")
    enrolled = vectors.mean(axis=0)
    enrolled /= np.linalg.norm(enrolled)
    with engine.begin() as conn:
        services = [r[0] for r in conn.execute(text(
            "select service_id from core.biometric_consents "
            "where user_id = :u and modality = 'face' and status = 'granted'"), {"u": user_id})]
        if not services:
            raise HTTPException(403, "face_consent_required")
        conn.execute(text("update core.biometric_templates set state = 'revoked' "
                          "where user_id = :u and modality = 'face' and state = 'active'"), {"u": user_id})
        conn.execute(text(
            "insert into core.biometric_templates (user_id, modality, model_name, model_version, embedding, quality) "
            "values (:u, 'face', :n, :v, cast(:e as real[]), :q)"),
            {"u": user_id, "n": infer.MODEL_NAME, "v": model.version, "e": enrolled.astype(float).tolist(),
             "q": float(similarity.min())})
        for service in services:
            conn.execute(text("insert into core.user_services (user_id, service_id) values (:u, :s) "
                              "on conflict do nothing"), {"u": user_id, "s": service})
        event(conn, user_id, "face_enroll", "success",
              {"samples": len(vectors), "model_version": model.version, **({"by_admin": actor} if actor else {})})
    return {"enrolled": True, "services": sorted(services), "samples_used": len(vectors), "model_version": model.version}


@router.post("/enroll")
def enroll_face(body: FaceEnrollBody, request: Request):
    user_id = current_user_id(request)
    rate_limit("face-enroll:" + user_id, 10)
    return store_face_template(user_id, body.samples)


@router.post("/verify")
def verify_face(body: FaceVerifyBody, request: Request):
    user_id = current_user_id(request)
    rate_limit("face-verify:" + user_id, 10)
    matched, similarity = verify_user_face(user_id, body.sample)
    with engine.begin() as conn:
        event(conn, user_id, "face_verify", "success" if matched else "failure", {"score": similarity})
    return {"matched": bool(matched), "score": round(similarity, 4), "threshold": face_verify_threshold(),
            "decision_model": infer.MODEL_NAME, "demo": True, "note": NOTE}


def face_search(samples: list[str], service: str, candidates=None) -> dict:
    """Quality gate, then face 1:N over the eligible gallery. Same result shape as api.palm_search."""
    model = load_model()
    frames = np.stack([frame_vector(s, model) for s in samples])
    if len(frames) > 1 and float((frames @ frames.T).min()) < infer.ENROLL_CONSISTENCY:
        raise HTTPException(422, "inconsistent_samples")
    probe = frames.mean(axis=0)
    probe /= np.linalg.norm(probe)
    with engine.connect() as conn:
        rows = eligible_gallery(conn, "face", infer.MODEL_NAME, service, candidates)
    scored = rank(probe, rows)
    best = scored[0] if scored else None
    runner_up = scored[1][0] if len(scored) > 1 else -1.0
    matched = bool(best and best[0] >= infer.IDENTIFY_THRESHOLD and best[0] - runner_up >= infer.IDENTIFY_MARGIN)
    return {"matched": matched, "best": best, "gallery_size": len(scored), "runner_up": runner_up,
            "threshold": infer.IDENTIFY_THRESHOLD, "margin": infer.IDENTIFY_MARGIN, "model_version": model.version}


@router.post("/identify")
def identify_face(body: FaceIdentifyBody, request: Request):
    """1:N search over users who joined `service` and consented to face for it."""
    if settings.terminal_key and request.headers.get("x-terminal-key") != settings.terminal_key:
        raise HTTPException(401, "terminal_key_required")
    rate_limit("face-identify:" + client_ip(request), 30)
    found = face_search(body.samples, body.service, body.candidates)
    best, scored_n, runner_up, matched = found["best"], found["gallery_size"], found["runner_up"], found["matched"]
    result = {"matched": matched, "gallery_size": scored_n, "runner_up": round(runner_up, 4) if scored_n > 1 else None,
              "threshold": found["threshold"], "margin": found["margin"], "decision_model": infer.MODEL_NAME,
              "model_version": found["model_version"], "demo": True, "note": NOTE}
    with engine.begin() as conn:
        if matched:
            user_id = str(best[1].user_id)
            event(conn, user_id, "face_identify", "success", {"score": best[0], "gallery": scored_n})
            return {**result, "user_id": user_id, "display_name": mask_name(best[1].full_name), "score": round(best[0], 4)}
        conn.execute(text("insert into core.security_events (event, outcome, detail) values "
                          "('face_identify', 'failure', cast(:d as jsonb))"),
                     {"d": json.dumps({"best": best[0] if best else None, "gallery": scored_n})})
    return {**result, "reason": "no_match", "score": round(best[0], 4) if best else None}
