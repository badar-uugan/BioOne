"""Face enrollment, verification and 1:N identification, using aligned LFW crops (real faces, no simulation)."""
import base64
from collections import defaultdict
from functools import lru_cache

import numpy as np
import pytest
from sqlalchemy import text

from app import security
from app.db import engine

from .test_register_palm import body, client  # noqa: F401  (client is a fixture)

pytest.importorskip("skimage")
from PIL import Image  # noqa: E402

from bioone_ai.face import infer  # noqa: E402
from bioone_ai.face.align import align_arcface  # noqa: E402
from bioone_ai.face.data import load_lfw_pairs  # noqa: E402
from bioone_ai.paths import DATASETS  # noqa: E402

CACHE = DATASETS / "face" / "cache" / "mtcnn_lfw.npz"
needs_data = pytest.mark.skipif(not (CACHE.is_file() and infer.ARCFACE_FILE.is_file()),
                                reason="LFW MTCNN cache or ArcFace weights missing")


@lru_cache(maxsize=1)
def people() -> dict:
    lfw = load_lfw_pairs()
    stored = np.load(CACHE)
    by_name = defaultdict(list)
    for i, path in enumerate(lfw.paths):
        if not np.isnan(stored["boxes"][i, 0]):
            by_name[path.parent.name].append((path, stored["points"][i]))
    return {n: v for n, v in by_name.items() if len(v) >= 6}


def crop(person: str, k: int) -> str:
    path, points = people()[person][k]
    with Image.open(path) as raw:
        return base64.b64encode(align_arcface(raw.convert("RGB"), points).tobytes()).decode()


@pytest.fixture(autouse=True)
def fresh_rate_limits():
    security._hits.clear()
    yield
    security._hits.clear()


def two_people():
    names = sorted(people())
    return names[0], names[1]


def test_face_enroll_needs_cookie(client):
    assert client.post("/api/biometric/face/enroll", json={"samples": ["x"] * 3}).status_code == 401


def test_face_enroll_rejects_blank_crops(client):
    client.post("/api/auth/register", json=body())  # face_consent defaults to false
    blank = base64.b64encode(bytes(infer.CROP_SIZE * infer.CROP_SIZE * 3)).decode()
    r = client.post("/api/biometric/face/enroll", json={"samples": [blank] * 3})
    assert r.status_code == 422 and r.json()["detail"] == "poor_quality"


@needs_data
def test_face_enroll_without_consent_is_forbidden(client):
    client.post("/api/auth/register", json=body())
    a, _ = two_people()
    r = client.post("/api/biometric/face/enroll", json={"samples": [crop(a, k) for k in range(3)]})
    assert r.status_code == 403 and r.json()["detail"] == "face_consent_required"


@needs_data
def test_face_flow_same_person_matches_other_does_not(client):
    a, b = two_people()
    uid = client.post("/api/auth/register", json=body(services=["b1pay"], face_consent=True)).json()["user_id"]
    r = client.post("/api/biometric/face/enroll", json={"samples": [crop(a, k) for k in range(3)]})
    assert r.status_code == 200, r.text
    with engine.connect() as conn:
        members = conn.execute(text("select count(*) from core.user_services where user_id=:u"), {"u": uid}).scalar_one()
        raw = conn.execute(text("select count(*) from core.biometric_templates where user_id=:u and modality='face' "
                                "and state='active' and array_length(embedding,1)=512"), {"u": uid}).scalar_one()
    assert members == 1 and raw == 1
    same = client.post("/api/biometric/face/verify", json={"sample": crop(a, 4)}).json()
    other = client.post("/api/biometric/face/verify", json={"sample": crop(b, 4)}).json()
    assert same["matched"] is True and other["matched"] is False and same["demo"] is True


@needs_data
def test_face_identify_is_scoped_to_service_and_consent(client):
    a, b = two_people()
    client.post("/api/auth/register", json=body(services=["b1pay"], face_consent=True))
    assert client.post("/api/biometric/face/enroll", json={"samples": [crop(a, k) for k in range(3)]}).status_code == 200
    hit = client.post("/api/biometric/face/identify", json={"samples": [crop(a, 4)], "service": "b1pay"}).json()
    assert hit["matched"] is True and hit["display_name"].endswith("***") and "full_name" not in hit
    miss = client.post("/api/biometric/face/identify", json={"samples": [crop(b, 4)], "service": "b1pay"}).json()
    assert miss["matched"] is False
    # The same face must not be found in a service the user never joined.
    other_service = client.post("/api/biometric/face/identify", json={"samples": [crop(a, 4)], "service": "b1id",
                                                                     "candidates": None}).json()
    assert other_service["matched"] is False or other_service["user_id"] != hit["user_id"]
