import base64
import uuid
from pathlib import Path

import numpy as np
import pytest
from fastapi.testclient import TestClient
from PIL import Image
from sqlalchemy import text

from app.db import engine
from app.main import app

ROI_DIR = Path(__file__).resolve().parents[2] / "datasets" / "palm" / "tongji_roi"
needs_data = pytest.mark.skipif(not ROI_DIR.is_dir(), reason="Tongji ROI dataset not extracted")


def roi(session: str, palm: int, k: int) -> str:
    """Base64 96x96 grayscale ROI of Tongji palm `palm` (1..600), image k (0..9)."""
    path = ROI_DIR / session / f"{(palm - 1) * 10 + k + 1:05d}.bmp"
    with Image.open(path) as im:
        px = np.asarray(im.convert("L").resize((96, 96), Image.Resampling.BILINEAR))
    return base64.b64encode(px.tobytes()).decode()


def body(**over):
    tag = uuid.uuid4().hex[:10]
    data = {"full_name": "Test User", "email": f"{tag}@example.test", "phone": "+97699" + str(int(tag, 16))[:6],
            "username": "u" + tag, "password": "correct-horse-1", "services": ["b1pay"], "palm_consent": True,
            "pin": "2580", "b1attend": {"university": "num", "student_id": "T" + tag.upper(), "program": "Computer science"}}
    data.update(over)
    return data


@pytest.fixture
def client():
    c = TestClient(app)
    created = []
    original = c.post

    def post(url, **kw):
        r = original(url, **kw)
        if url == "/api/auth/register" and r.status_code == 201:
            created.append(r.json()["user_id"])
        return r

    c.post = post
    yield c
    with engine.begin() as conn:
        for uid in created:
            conn.execute(text("delete from core.users where id = :u"), {"u": uid})


def test_register_requires_palm_consent(client):
    assert client.post("/api/auth/register", json=body(palm_consent=False)).status_code == 422


def test_register_rejects_weak_input(client):
    assert client.post("/api/auth/register", json=body(password="short")).status_code == 422
    assert client.post("/api/auth/register", json=body(services=[])).status_code == 422
    assert client.post("/api/auth/register", json=body(services=["b1health"])).status_code == 422


def test_register_creates_pending_account_without_membership(client):
    data = body(services=["b1pay"])
    r = client.post("/api/auth/register", json=data)
    assert r.status_code == 201 and r.json()["contact_verified"] is False
    with engine.connect() as conn:
        status = conn.execute(text("select status from core.users where username=:u"), {"u": data["username"]}).scalar_one()
        members = conn.execute(text("select count(*) from core.user_services where user_id=:u"), {"u": r.json()["user_id"]}).scalar_one()
    assert status == "pending" and members == 0  # membership only after enrollment


def test_duplicate_is_generic_conflict(client):
    data = body()
    assert client.post("/api/auth/register", json=data).status_code == 201
    again = client.post("/api/auth/register", json={**body(), "email": data["email"]})
    assert again.status_code == 409 and again.json()["detail"] == "account_unavailable"


def test_enroll_needs_cookie(client):
    assert client.post("/api/biometric/palm/enroll", json={"samples": ["x"] * 3}).status_code == 401


def test_blank_samples_rejected(client):
    client.post("/api/auth/register", json=body())
    blank = base64.b64encode(bytes(96 * 96)).decode()
    r = client.post("/api/biometric/palm/enroll", json={"samples": [blank] * 3})
    assert r.status_code == 422 and r.json()["detail"] == "poor_quality"


def test_verify_before_enroll_is_conflict(client):
    client.post("/api/auth/register", json=body())
    noise = base64.b64encode(np.random.default_rng(1).integers(40, 200, 96 * 96, dtype=np.uint8).tobytes()).decode()
    assert client.post("/api/biometric/palm/verify", json={"sample": noise}).status_code == 409


@needs_data
def test_full_flow_same_palm_matches_other_palm_does_not(client):
    data = body(services=["b1pay", "b1attend"])
    uid = client.post("/api/auth/register", json=data).json()["user_id"]
    enrolled = client.post("/api/biometric/palm/enroll", json={"samples": [roi("session1", 7, k) for k in range(4)]})
    assert enrolled.status_code == 200, enrolled.text
    assert enrolled.json()["services"] == ["b1attend", "b1pay"]
    with engine.connect() as conn:
        members = conn.execute(text("select count(*) from core.user_services where user_id=:u"), {"u": uid}).scalar_one()
        active = conn.execute(text("select count(*) from core.biometric_templates where user_id=:u and state='active'"), {"u": uid}).scalar_one()
    assert members == 2 and active == 1  # one HOG-cosine template per modality
    same = client.post("/api/biometric/palm/verify", json={"sample": roi("session2", 7, 3)}).json()
    other = client.post("/api/biometric/palm/verify", json={"sample": roi("session2", 301, 3)}).json()
    assert same["matched"] is True and other["matched"] is False
    assert same["demo"] is True


@needs_data
def test_reenroll_revokes_previous_template(client):
    uid = client.post("/api/auth/register", json=body()).json()["user_id"]
    for palm in (11, 12):
        assert client.post("/api/biometric/palm/enroll", json={"samples": [roi("session1", palm, k) for k in range(3)]}).status_code == 200
    with engine.connect() as conn:
        rows = conn.execute(text("select state, count(*) from core.biometric_templates where user_id=:u group by state"), {"u": uid}).all()
    assert dict(rows) == {"active": 1, "revoked": 1}


@pytest.fixture(autouse=False)
def fresh_limits():
    """Each of these tests registers several accounts; start from an empty per-IP limiter."""
    from app import security
    security._hits.clear()
    yield
    security._hits.clear()


@pytest.mark.usefixtures("fresh_limits")
def test_register_without_phone_or_email(client):
    data = body()
    data.pop("email"); data.pop("phone")
    assert client.post("/api/auth/register", json=data).status_code == 201


@pytest.mark.usefixtures("fresh_limits")
def test_b1pay_needs_a_four_digit_pin_that_is_not_trivial(client):
    data = body(services=["b1pay"])
    data.pop("pin")
    assert client.post("/api/auth/register", json=data).json()["detail"] == "pin_required"
    for pin in ("123", "12345", "abcd", "1111", "1234", "9876"):
        assert client.post("/api/auth/register", json=body(pin=pin)).status_code == 422, pin


@pytest.mark.usefixtures("fresh_limits")
def test_b1attend_needs_a_student_profile(client):
    data = body(services=["b1attend"])
    data.pop("b1attend")
    assert client.post("/api/auth/register", json=data).json()["detail"] == "student_profile_required"


@needs_data
@pytest.mark.usefixtures("fresh_limits")
def test_teacher_finds_a_b1attend_student_by_id_only_after_enrollment(client):
    data = body(services=["b1attend"])
    student_id = data["b1attend"]["student_id"]
    uid = client.post("/api/auth/register", json=data).json()["user_id"]
    client.post("/api/auth/login", json={"login": data["username"], "password": data["password"]})  # lookup needs a signed-in account
    assert client.get(f"/api/b1attend/students/{student_id}").status_code == 404  # no membership until palm enrollment
    assert client.post("/api/biometric/palm/enroll", json={"samples": [roi("session1", 33, k) for k in range(4)]}).status_code == 200
    found = client.get(f"/api/b1attend/students/{student_id.lower()}", params={"university": "num"}).json()
    assert found["user_id"] == uid and found["enrolled"] == ["palm"] and found["program"] == "Computer science"
    assert client.get(f"/api/b1attend/students/{student_id}", params={"university": "muls"}).status_code == 404


@pytest.mark.usefixtures("fresh_limits")
def test_b1pay_only_user_is_not_a_b1attend_student(client):
    data = body(services=["b1pay"])
    client.post("/api/auth/register", json=data)
    client.post("/api/auth/login", json={"login": data["username"], "password": data["password"]})  # lookup needs a signed-in account
    assert client.get(f"/api/b1attend/students/{data['b1attend']['student_id']}").status_code == 404
