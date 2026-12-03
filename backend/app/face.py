"""Face enrollment, 1:1 verification and 1:N identification (ArcFace MobileFaceNet).

Samples are aligned 112x112 RGB crops (base64 of the raw 37632 bytes) produced in the browser.
Raw images are never stored: only the averaged embedding template is.
"""
import base64

import numpy as np
from fastapi import APIRouter, HTTPException, Request
from sqlalchemy import text

from bioone_ai.face import infer

from .api import (EnrollBody, IdentifyBody, VerifyBody, client_ip, event, mask_name)
from .config import settings
from .db import engine
from .security import current_user_id, rate_limit

router = APIRouter(prefix="/api/biometric/face")
CROP_BYTES = infer.CROP_SIZE * infer.CROP_SIZE * 3
NOTE = "Thresholds were calibrated on LFW web photos, not webcam captures."


def decode_crop(encoded: str) -> np.ndarray:
    try:
        raw = base64.b64decode(encoded, validate=True)
    except ValueError:
        raise HTTPException(422, "invalid_sample")
    if len(raw) != CROP_BYTES:
        raise HTTPException(422, "invalid_sample")
    return np.frombuffer(raw, dtype=np.uint8).reshape(infer.CROP_SIZE, infer.CROP_SIZE, 3)


def load_model() -> infer.FaceModel:
    try:
        return infer.load_model()
    except infer.FaceModelUnavailable:
        # Fail closed: never fake a recognition result.
        raise HTTPException(503, "face_model_unavailable")


@router.post("/enroll")
def enroll_face(body: EnrollBody, request: Request):
    user_id = current_user_id(request)
    rate_limit("face-enroll:" + user_id, 10)
    crops = [decode_crop(s) for s in body.samples]
    good = [c for c in crops if infer.quality(c)[0]]
    # Enrollment is the reference for every later payment: a single dark or blurry frame rejects it.
    if len(good) < 3 or len(good) < len(crops):
        raise HTTPException(422, "poor_quality")
    model = load_model()
    embeddings = infer.embed(np.stack(good), model)
    similarity = embeddings @ embeddings.T
    if float(similarity.min()) < infer.ENROLL_CONSISTENCY:
        raise HTTPException(422, "inconsistent_samples")
    template = embeddings.mean(axis=0)
    template /= np.linalg.norm(template)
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
            {"u": user_id, "n": infer.MODEL_NAME, "v": model.version, "e": template.astype(float).tolist(),
             "q": float(similarity.min())})
        for service in services:
            conn.execute(text("insert into core.user_services (user_id, service_id) values (:u, :s) "
                              "on conflict do nothing"), {"u": user_id, "s": service})
        event(conn, user_id, "face_enroll", "success", {"samples": len(good), "model_version": model.version})
    return {"enrolled": True, "services": sorted(services), "samples_used": len(good),
            "model_version": model.version}


@router.post("/verify")
def verify_face(body: VerifyBody, request: Request):
    user_id = current_user_id(request)
    rate_limit("face-verify:" + user_id, 10)
    crop = decode_crop(body.sample)
    if not infer.quality(crop)[0]:
        raise HTTPException(422, "poor_quality")
    model = load_model()
    with engine.connect() as conn:
        row = conn.execute(text(
            "select embedding from core.biometric_templates "
            "where user_id = :u and modality = 'face' and state = 'active' and model_name = :m"),
            {"u": user_id, "m": infer.MODEL_NAME}).first()
    if row is None:
        raise HTTPException(409, "not_enrolled")
    similarity = infer.score(infer.embed(crop[None], model)[0], np.asarray(row.embedding, dtype=np.float32))
    matched = similarity >= infer.VERIFY_THRESHOLD
    with engine.begin() as conn:
        event(conn, user_id, "face_verify", "success" if matched else "failure", {"score": similarity})
    return {"matched": bool(matched), "score": round(similarity, 4), "threshold": infer.VERIFY_THRESHOLD,
            "decision_model": "arcface-mbf", "model_version": model.version, "demo": True, "note": NOTE}


@router.post("/identify")
def identify_face(body: IdentifyBody, request: Request):
    """1:N search over users who joined `service` and consented to face for it. Same terminal-key rule as palm."""
    if settings.terminal_key and request.headers.get("x-terminal-key") != settings.terminal_key:
        raise HTTPException(401, "terminal_key_required")
    rate_limit("face-identify:" + client_ip(request), 30)
    crops = [decode_crop(s) for s in body.samples]
    # Every frame must be usable: one bad frame in dim light is a reason to retry, never to guess.
    if not all(infer.quality(c)[0] for c in crops):
        raise HTTPException(422, "poor_quality")
    model = load_model()
    frames = infer.embed(np.stack(crops), model)
    if len(frames) > 1 and float((frames @ frames.T).min()) < infer.PROBE_CONSISTENCY:
        raise HTTPException(422, "poor_quality")
    probe = frames.mean(axis=0)
    probe /= np.linalg.norm(probe)
    with engine.connect() as conn:
        rows = conn.execute(text(
            "select t.user_id, u.full_name, t.embedding from core.biometric_templates t "
            "join core.users u on u.id = t.user_id and u.status <> 'suspended' "
            "join core.user_services s on s.user_id = t.user_id and s.service_id = :svc and s.status = 'active' "
            "where t.modality = 'face' and t.state = 'active' and t.model_name = :m "
            "and exists (select 1 from core.biometric_consents c where c.user_id = t.user_id "
            "and c.service_id = :svc and c.modality = 'face' and c.status = 'granted')"
            + (" and t.user_id = any(cast(:ids as uuid[]))" if body.candidates is not None else "")),
            {"svc": body.service, "m": infer.MODEL_NAME,
             **({"ids": [str(c) for c in body.candidates]} if body.candidates is not None else {})}).all()
    scored = sorted(((infer.score(probe, np.asarray(r.embedding, dtype=np.float32)), r) for r in rows),
                    key=lambda pair: pair[0], reverse=True)
    best = scored[0] if scored else None
    runner_up = scored[1][0] if len(scored) > 1 else -1.0
    # Each individual frame must also pick the same best user, not just their average.
    frames_agree = bool(best) and all(
        float(np.dot(f, np.asarray(best[1].embedding, dtype=np.float32))) >= infer.WEBCAM_IDENTIFY_THRESHOLD - 0.05
        for f in frames)
    matched = bool(best and frames_agree and best[0] >= infer.WEBCAM_IDENTIFY_THRESHOLD
                   and best[0] - runner_up >= infer.WEBCAM_IDENTIFY_MARGIN)
    result = {"matched": matched, "gallery_size": len(scored), "runner_up": round(runner_up, 4) if len(scored) > 1 else None,
              "threshold": infer.WEBCAM_IDENTIFY_THRESHOLD, "margin": infer.WEBCAM_IDENTIFY_MARGIN, "decision_model": "arcface-mbf",
              "model_version": model.version, "demo": True, "note": NOTE}
    with engine.begin() as conn:
        if matched:
            user_id = str(best[1].user_id)
            event(conn, user_id, "face_identify", "success", {"score": best[0], "gallery": len(scored)})
            return {**result, "user_id": user_id, "display_name": mask_name(best[1].full_name), "score": round(best[0], 4)}
        conn.execute(text("insert into core.security_events (event, outcome, detail) values "
                          "('face_identify', 'failure', cast(:d as jsonb))"),
                     {"d": __import__("json").dumps({"best": best[0] if best else None, "gallery": len(scored)})})
    return {**result, "reason": "no_match", "score": round(best[0], 4) if best else None}
