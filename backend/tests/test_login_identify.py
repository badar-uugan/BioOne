"""Sign-in session and 1:N palm identification used by the B1Pay demo POS."""
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import text

from app import security

from app.db import engine
from app.main import app

from .test_register_palm import body, client, needs_data, roi  # noqa: F401  (client is a fixture)


@pytest.fixture(autouse=True)
def fresh_rate_limits():
    """These tests register many users; leave the per-IP limiter as the other test files expect it."""
    security._hits.clear()
    yield
    security._hits.clear()


def register(client, **over):
    data = body(**over)
    r = client.post("/api/auth/register", json=data)
    assert r.status_code == 201, r.text
    return data, r.json()["user_id"]


def test_login_with_email_or_username_then_me_and_logout(client):
    data, uid = register(client)
    fresh = TestClient(app)
    assert fresh.get("/api/auth/me").status_code == 401
    r = fresh.post("/api/auth/login", json={"login": data["email"].upper(), "password": data["password"]})
    assert r.status_code == 200 and r.json()["id"] == uid
    me = fresh.get("/api/auth/me").json()
    assert me["full_name"] == data["full_name"] and me["services"] == [] and me["palm_enrolled"] is False
    assert fresh.post("/api/auth/logout").status_code == 200
    assert fresh.get("/api/auth/me").status_code == 401
    again = TestClient(app).post("/api/auth/login", json={"login": data["username"], "password": data["password"]})
    assert again.status_code == 200


def test_login_failures_share_one_answer(client):
    data, _ = register(client)
    wrong = TestClient(app).post("/api/auth/login", json={"login": data["email"], "password": "wrong-password"})
    unknown = TestClient(app).post("/api/auth/login", json={"login": "nobody@example.test", "password": "x" * 10})
    assert wrong.status_code == unknown.status_code == 401
    assert wrong.json()["detail"] == unknown.json()["detail"] == "bad_credentials"


def test_revoked_session_is_rejected(client):
    data, uid = register(client)
    fresh = TestClient(app)
    fresh.post("/api/auth/login", json={"login": data["email"], "password": data["password"]})
    with engine.begin() as conn:
        conn.execute(text("update core.sessions set revoked_at = now() where user_id = :u"), {"u": uid})
    assert fresh.get("/api/auth/me").status_code == 401


def test_identify_rejects_blank_sample(client):
    blank = __import__("base64").b64encode(bytes(96 * 96)).decode()
    r = TestClient(app).post("/api/biometric/palm/identify", json={"samples": [blank]})
    assert r.status_code == 422


def enroll(palm: int, services: list[str], name: str = "Test User") -> str:
    """Registers and enrolls Tongji palm `palm` in its own client (own enrollment cookie)."""
    c = TestClient(app)
    r = c.post("/api/auth/register", json=body(services=services, full_name=name))
    assert r.status_code == 201
    assert c.post("/api/biometric/palm/enroll", json={"samples": [roi("session1", palm, k) for k in range(4)]}).status_code == 200
    return r.json()["user_id"]


@needs_data
def test_identify_finds_the_right_b1pay_user_among_many():
    created = [enroll(7, ["b1pay"], "Бат Эрдэнэ"), enroll(301, ["b1pay"]), enroll(12, ["b1attend"])]
    try:
        pos = TestClient(app)
        hit = pos.post("/api/biometric/palm/identify", json={"samples": [roi("session2", 7, 3)]}).json()
        assert hit["matched"] is True and hit["user_id"] == created[0] and hit["display_name"] == "Б. Эрд***"
        assert hit["gallery_size"] >= 2 and hit["demo"] is True
        # palm 12 is enrolled for B1Attend only, so B1Pay must not find it
        miss = pos.post("/api/biometric/palm/identify", json={"samples": [roi("session2", 12, 3)]}).json()
        assert miss.get("user_id") != created[2]
        b1attend = pos.post("/api/biometric/palm/identify", json={"samples": [roi("session2", 12, 3)], "service": "b1attend"}).json()
        assert b1attend["matched"] is True and b1attend["user_id"] == created[2]
    finally:
        with engine.begin() as conn:
            for uid in created:
                conn.execute(text("delete from core.users where id = :u"), {"u": uid})


@needs_data
def test_identify_candidates_limit_the_gallery_to_a_class_roster():
    """B1Attend classroom terminal: only the listed user ids (the class roster) are searched."""
    created = [enroll(21, ["b1attend"], "Номин Бат"), enroll(44, ["b1attend"])]
    try:
        terminal = TestClient(app)
        probe = {"samples": [roi("session2", 21, 3)], "service": "b1attend"}
        hit = terminal.post("/api/biometric/palm/identify", json={**probe, "candidates": created}).json()
        assert hit["matched"] is True and hit["user_id"] == created[0] and hit["gallery_size"] == 2
        # Same palm, but its owner is not on this class roster: must not be found.
        miss = terminal.post("/api/biometric/palm/identify", json={**probe, "candidates": [created[1]]}).json()
        assert miss["matched"] is False and miss["gallery_size"] == 1
        bad = terminal.post("/api/biometric/palm/identify", json={**probe, "candidates": ["not-a-uuid"]})
        assert bad.status_code == 422
    finally:
        with engine.begin() as conn:
            for uid in created:
                conn.execute(text("delete from core.users where id = :u"), {"u": uid})


def test_enroll_session_needs_login_and_password(client):
    data, _ = register(client)
    fresh = TestClient(app)
    assert fresh.post("/api/auth/enroll-session", json={"password": data["password"]}).status_code == 401
    fresh.post("/api/auth/login", json={"login": data["email"], "password": data["password"]})
    assert fresh.post("/api/auth/enroll-session", json={"password": "wrong-password"}).status_code == 401
    assert "bioone_enroll" not in fresh.cookies
    r = fresh.post("/api/auth/enroll-session", json={"password": data["password"]})
    assert r.status_code == 200 and "bioone_enroll" in fresh.cookies
    # The cookie opens the enroll endpoints; a blank sample is rejected on quality, not on the session.
    blank = fresh.post("/api/biometric/palm/enroll", json={"samples": ["A" * 12288] * 3})
    assert blank.status_code != 401


def test_delete_account_erases_user_and_ends_session(client):
    data, uid = register(client)
    fresh = TestClient(app)
    assert fresh.delete("/api/auth/account").status_code == 401
    assert fresh.post("/api/auth/login", json={"login": data["email"], "password": data["password"]}).status_code == 200
    assert fresh.delete("/api/auth/account").status_code == 200
    assert fresh.get("/api/auth/me").status_code == 401
    with engine.connect() as conn:
        assert conn.execute(text("select 1 from core.users where id = :u"), {"u": uid}).first() is None
    again = TestClient(app).post("/api/auth/login", json={"login": data["email"], "password": data["password"]})
    assert again.status_code == 401


def test_login_is_limited_per_account_even_when_the_ip_changes():
    security._hits.clear()
    c = TestClient(app)
    codes = [c.post("/api/auth/login", json={"login": "no.such.user", "password": "x"}, headers={"x-forwarded-for": f"10.0.0.{i}"}).status_code for i in range(12)]
    assert codes[:10] == [401] * 10 and codes[10] == 429
    security._hits.clear()
