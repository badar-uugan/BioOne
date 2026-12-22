"""Face enrollment, 1:1 verification and 1:N identification with real LFW photos (YuNet + SFace, no simulation)."""
import base64
from functools import lru_cache

import cv2
import numpy as np
import pytest

from sqlalchemy import text

from app import security
from app.db import engine

from .test_register_palm import body, client  # noqa: F401  (client is a fixture)

from bioone_ai.face import infer  # noqa: E402
from bioone_ai.paths import DATASETS  # noqa: E402

LFW = DATASETS / "face" / "lfw_home" / "lfw"
needs_data = pytest.mark.skipif(not (LFW.is_dir() and infer.DETECTOR_FILE.is_file() and infer.RECOGNIZER_FILE.is_file()),
                                reason="LFW or YuNet/SFace weights missing")
PEOPLE = ("George_W_Bush", "Colin_Powell", "Tony_Blair")


@lru_cache(maxsize=None)
def photo(person: str, k: int) -> str:
    """A webcam-sized (640 px) JPEG of LFW photo k of `person`, base64."""
    path = sorted((LFW / person).glob("*.jpg"))[k]
    image = cv2.resize(cv2.imread(str(path)), (640, 640), interpolation=cv2.INTER_CUBIC)
    ok, jpeg = cv2.imencode(".jpg", image, [cv2.IMWRITE_JPEG_QUALITY, 92])
    assert ok
    return base64.b64encode(jpeg.tobytes()).decode()


@pytest.fixture(autouse=True)
def fresh_rate_limits():
    security._hits.clear()
    yield
    security._hits.clear()


def test_face_enroll_needs_cookie(client):
    assert client.post("/api/biometric/face/enroll", json={"samples": ["x"] * 3}).status_code == 401


def test_face_enroll_rejects_non_images_and_blank_frames(client):
    client.post("/api/auth/register", json=body(services=["b1pay"], face_consent=True))
    junk = base64.b64encode(b"not an image").decode()
    assert client.post("/api/biometric/face/enroll", json={"samples": [junk] * 3}).status_code == 422
    ok, blank = cv2.imencode(".jpg", np.full((480, 640, 3), 128, np.uint8))
    r = client.post("/api/biometric/face/enroll", json={"samples": [base64.b64encode(blank.tobytes()).decode()] * 3})
    assert r.status_code == 422 and r.json()["detail"] == "no_face"


@needs_data
def test_face_enroll_without_consent_is_forbidden(client):
    client.post("/api/auth/register", json=body())
    r = client.post("/api/biometric/face/enroll", json={"samples": [photo(PEOPLE[0], k) for k in range(3)]})
    assert r.status_code == 403 and r.json()["detail"] == "face_consent_required"


@needs_data
def test_face_flow_same_person_matches_other_does_not(client):
    a, b = PEOPLE[0], PEOPLE[1]
    uid = client.post("/api/auth/register", json=body(services=["b1pay"], face_consent=True)).json()["user_id"]
    r = client.post("/api/biometric/face/enroll", json={"samples": [photo(a, k) for k in range(3)]})
    assert r.status_code == 200, r.text
    with engine.connect() as conn:
        members = conn.execute(text("select count(*) from core.user_services where user_id=:u"), {"u": uid}).scalar_one()
        dims = conn.execute(text("select array_length(embedding,1) from core.biometric_templates where user_id=:u "
                                 "and modality='face' and state='active'"), {"u": uid}).scalar_one()
    assert members == 1 and dims == infer.MODEL_FEATURE_DIM
    same = client.post("/api/biometric/face/verify", json={"sample": photo(a, 4)}).json()
    other = client.post("/api/biometric/face/verify", json={"sample": photo(b, 4)}).json()
    assert same["matched"] is True and other["matched"] is False and same["demo"] is True


@needs_data
def test_face_identify_is_scoped_to_service_and_consent(client):
    a, b = PEOPLE[0], PEOPLE[1]
    client.post("/api/auth/register", json=body(services=["b1attend"], face_consent=True))
    assert client.post("/api/biometric/face/enroll", json={"samples": [photo(a, k) for k in range(3)]}).status_code == 200
    hit = client.post("/api/biometric/face/identify", json={"samples": [photo(a, 4)], "service": "b1attend"}).json()
    assert hit["matched"] is True and hit["display_name"].endswith("***") and "full_name" not in hit
    miss = client.post("/api/biometric/face/identify", json={"samples": [photo(b, 4)], "service": "b1attend"}).json()
    assert miss["matched"] is False
    # The same face must not be found in a service the user never joined.
    other = client.post("/api/biometric/face/identify", json={"samples": [photo(a, 4)], "service": "b1pay"}).json()
    assert other["matched"] is False or other["user_id"] != hit["user_id"]


@needs_data
def test_face_liveness_rejects_a_spoof_and_fails_closed(client, monkeypatch):
    from bioone_ai.face import liveness
    from app.config import settings
    client.post("/api/auth/register", json=body(services=["b1pay"], face_consent=True))
    monkeypatch.setattr(settings, "face_liveness_threshold", 0.5)
    monkeypatch.setattr(liveness, "real_score", lambda image, face, model=None: 0.1)
    r = client.post("/api/biometric/face/enroll", json={"samples": [photo(PEOPLE[0], k) for k in range(3)]})
    assert r.status_code == 422 and r.json()["detail"] == "spoof_suspected"

    def missing(image, face, model=None):
        raise liveness.LivenessModelUnavailable("gone")
    monkeypatch.setattr(liveness, "real_score", missing)
    r = client.post("/api/biometric/face/enroll", json={"samples": [photo(PEOPLE[0], k) for k in range(3)]})
    assert r.status_code == 503 and r.json()["detail"] == "liveness_model_unavailable"


@pytest.mark.skipif(not all(p.is_file() for p, _ in __import__("bioone_ai.face.liveness", fromlist=["MODELS"]).MODELS),
                    reason="MiniFASNet weights missing")
@needs_data
def test_real_liveness_model_scores_a_photo_and_a_blank():
    from bioone_ai.face import liveness
    image = cv2.imdecode(np.frombuffer(base64.b64decode(photo(PEOPLE[0], 3)), np.uint8), cv2.IMREAD_COLOR)
    face = infer.assess(image).face
    score = liveness.real_score(image, face)
    assert 0.0 <= score <= 1.0
    assert score > 0.5  # an ordinary camera photo of a person, not a screen or print
