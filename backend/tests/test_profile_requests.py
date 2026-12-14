"""Forgot password, own-profile editing and B1Attend enrollment requests."""
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import text

from app import security
from app.config import settings
from app.db import engine
from app.main import app

from .test_register_palm import body, needs_data, roi

COURSE = "SE-330"


@pytest.fixture(autouse=True)
def clean():
    security._hits.clear()
    with engine.begin() as conn:
        conn.execute(text("delete from b1attend.roster where course_id = :c"), {"c": COURSE})
        conn.execute(text("delete from b1attend.enroll_requests where course_id = :c"), {"c": COURSE})
    yield
    security._hits.clear()


@pytest.fixture
def user():
    """One account with a phone number and a B1Attend profile. Deleted afterwards."""
    c = TestClient(app)
    data = body(services=["b1attend"], phone="+97699112233", full_name="Reset Person")
    r = c.post("/api/auth/register", json=data)
    assert r.status_code == 201, r.text
    uid = r.json()["user_id"]
    assert c.post("/api/auth/login", json={"login": data["username"], "password": data["password"]}).status_code == 200
    yield {"data": data, "id": uid, "client": c}
    with engine.begin() as conn:
        conn.execute(text("delete from core.users where id = :u"), {"u": uid})


def test_reset_password_needs_matching_details(user, monkeypatch):
    monkeypatch.setattr(settings, "password_reset_enabled", True)
    d = user["data"]
    anon = TestClient(app)
    base = {"login": d["username"], "full_name": "Reset Person", "phone": "+97699112233", "new_password": "brand-new-pass-9"}
    assert anon.post("/api/auth/password/reset", json={**base, "phone": "+97600000000"}).status_code == 400
    assert anon.post("/api/auth/password/reset", json={**base, "full_name": "Someone Else"}).status_code == 400
    assert anon.post("/api/auth/password/reset", json={**base, "login": "nobody.here"}).status_code == 400
    assert anon.post("/api/auth/password/reset", json={**base, "phone": None}).status_code == 422  # a second detail is required
    assert TestClient(app).post("/api/auth/login", json={"login": d["username"], "password": d["password"]}).status_code == 200
    assert anon.post("/api/auth/password/reset", json=base).status_code == 200
    assert user["client"].get("/api/auth/me").status_code == 401  # old sessions are signed out
    assert TestClient(app).post("/api/auth/login", json={"login": d["username"], "password": d["password"]}).status_code == 401
    assert TestClient(app).post("/api/auth/login", json={"login": d["username"], "password": "brand-new-pass-9"}).status_code == 200


def test_profile_is_own_only_and_validated(user):
    c = user["client"]
    assert TestClient(app).get("/api/auth/profile").status_code == 401
    assert TestClient(app).put("/api/auth/profile", json={"full_name": "X Y"}).status_code == 401
    r = c.put("/api/auth/profile", json={"full_name": "New Name", "email": "NEW@example.test", "phone": "+97688001122",
                                         "avatar": "data:image/png;base64,iVBORw0KGgo=", "program": "Applied mathematics"})
    assert r.status_code == 200, r.text
    p = r.json()
    assert p["full_name"] == "New Name" and p["email"] == "new@example.test" and p["phone"] == "+97688001122"
    assert p["avatar"].startswith("data:image/png") and p["student"]["program"] == "Applied mathematics"
    assert c.put("/api/auth/profile", json={"full_name": "New Name", "avatar": "data:text/html;base64,AAAA"}).status_code == 422
    assert c.put("/api/auth/profile", json={"full_name": "New Name", "email": "not-an-email"}).status_code == 422
    # Someone else's phone is refused without saying whose it is.
    other = TestClient(app)
    d2 = body(services=["b1pay"], phone="+97677889900")
    uid2 = other.post("/api/auth/register", json=d2).json()["user_id"]
    try:
        assert c.put("/api/auth/profile", json={"full_name": "New Name", "phone": "+97677889900"}).status_code == 409
    finally:
        with engine.begin() as conn:
            conn.execute(text("delete from core.users where id = :u"), {"u": uid2})


@needs_data
def test_enrollment_request_flow():
    security._hits.clear()
    c = TestClient(app)
    data = body(services=["b1attend"])
    uid = c.post("/api/auth/register", json=data).json()["user_id"]
    try:
        assert c.post("/api/biometric/palm/enroll", json={"samples": [roi("session1", 71, k) for k in range(4)]}).status_code == 200
        assert c.post("/api/auth/login", json={"login": data["username"], "password": data["password"]}).status_code == 200
        teacher = c  # any signed-in account may act as teacher in the demo
        assert TestClient(app).post("/api/b1attend/requests", json={"course_id": COURSE}).status_code == 401
        assert c.post("/api/b1attend/requests", json={"course_id": "NOPE-1"}).status_code == 404
        made = c.post("/api/b1attend/requests", json={"course_id": COURSE})
        assert made.status_code == 201 and made.json()["status"] == "pending"
        assert c.post("/api/b1attend/requests", json={"course_id": COURSE}).status_code == 409  # no duplicates
        assert [r["status"] for r in c.get("/api/b1attend/requests/mine").json()["requests"]] == ["pending"]
        pending = teacher.get(f"/api/b1attend/courses/{COURSE}/requests").json()["requests"]
        assert len(pending) == 1 and pending[0]["student_id"] == data["b1attend"]["student_id"]
        rid = pending[0]["id"]
        state = teacher.post(f"/api/b1attend/requests/{rid}/decide", json={"approve": True}).json()
        assert [s["user_id"] for s in state["roster"]] == [uid]
        assert teacher.post(f"/api/b1attend/requests/{rid}/decide", json={"approve": False}).status_code == 409
        assert c.post("/api/b1attend/requests", json={"course_id": COURSE}).status_code == 409  # already enrolled
        assert c.get("/api/b1attend/requests/mine").json()["requests"][0]["status"] == "approved"
    finally:
        with engine.begin() as conn:
            conn.execute(text("delete from core.users where id = :u"), {"u": uid})


@needs_data
def test_universities_do_not_mix():
    """A МУИС class refuses ШУТИС students and their requests; a session records its kind."""
    security._hits.clear()
    c = TestClient(app)
    teacher = c  # signed in below
    data = body(services=["b1attend"])
    data["b1attend"]["university"] = "must"
    data["b1attend"]["student_id"] = "B123456"
    uid = c.post("/api/auth/register", json=data).json()["user_id"]
    try:
        assert c.post("/api/biometric/palm/enroll", json={"samples": [roi("session1", 72, k) for k in range(4)]}).status_code == 200
        assert c.post("/api/auth/login", json={"login": data["username"], "password": data["password"]}).status_code == 200
        assert c.post("/api/b1attend/requests", json={"course_id": "CS-101"}).status_code == 403  # МУИС class
        assert teacher.post("/api/b1attend/courses/CS-101/roster", json={"university": "must", "student_id": "B123456"}).status_code == 422
        assert c.post("/api/b1attend/requests", json={"course_id": "ICSI253"}).status_code == 201  # own university
        opened = teacher.post("/api/b1attend/courses/ICSI253/sessions", json={"kind": "lab"}).json()
        assert opened["university"] == "must" and opened["sessions"][0]["kind"] == "lab"
        assert teacher.post("/api/b1attend/courses/ICSI262/sessions", json={"kind": "exam"}).status_code == 422
    finally:
        with engine.begin() as conn:
            conn.execute(text("delete from b1attend.class_sessions where course_id in ('ICSI253','ICSI262')"))
            conn.execute(text("delete from core.users where id = :u"), {"u": uid})


def test_reset_is_off_by_default():
    """Name + phone / student ID are not secrets, so the flow is closed until a code goes to the owner."""
    r = TestClient(app).post("/api/auth/password/reset", json={"login": "someone", "full_name": "Some One", "phone": "+97699112233", "new_password": "brand-new-pass-9"})
    assert r.status_code == 503 and r.json()["detail"] == "reset_disabled"
