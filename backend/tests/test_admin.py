"""Admin console API: access control, user edit, biometric enrollment on behalf, audit trail, runtime thresholds."""
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import text

from app import runtime_settings, security
from app.db import engine
from app.main import app

from .test_register_palm import body, client, needs_data, roi  # noqa: F401  (client is a fixture)


@pytest.fixture(autouse=True)
def fresh_rate_limits():
    security._hits.clear()
    yield
    security._hits.clear()


@pytest.fixture
def admin(client):  # noqa: F811
    """A registered account promoted to admin, signed in through /api/admin/login."""
    data = body()
    uid = client.post("/api/auth/register", json=data).json()["user_id"]
    with engine.begin() as conn:
        conn.execute(text("update core.users set role = 'admin' where id = :u"), {"u": uid})
    session = TestClient(app)
    assert session.post("/api/admin/login", json={"login": data["username"], "password": data["password"]}).status_code == 200
    yield session, uid
    with engine.begin() as conn:
        conn.execute(text("delete from core.app_settings"))
    runtime_settings.forget()


def make_user(client, **over):  # noqa: F811
    data = body(**over)
    r = client.post("/api/auth/register", json=data)
    assert r.status_code == 201, r.text
    return data, r.json()["user_id"]


def test_admin_routes_reject_anonymous_and_normal_users(client):  # noqa: F811
    assert TestClient(app).get("/api/admin/users").status_code == 401
    data, _ = make_user(client)
    user = TestClient(app)
    assert user.post("/api/auth/login", json={"login": data["username"], "password": data["password"]}).status_code == 200
    assert user.get("/api/admin/users").status_code == 403  # signed in, but not an admin
    assert user.get("/api/admin/overview").status_code == 403
    # the admin login answers a normal user exactly like a wrong password
    other = TestClient(app).post("/api/admin/login", json={"login": data["username"], "password": data["password"]})
    assert other.status_code == 401 and other.json()["detail"] == "bad_credentials"


def test_demoted_admin_loses_access_immediately(admin):
    session, uid = admin
    assert session.get("/api/admin/overview").status_code == 200
    with engine.begin() as conn:
        conn.execute(text("update core.users set role = 'user' where id = :u"), {"u": uid})
    assert session.get("/api/admin/overview").status_code == 403


def test_list_search_and_detail_hide_biometric_vectors(admin, client):  # noqa: F811
    session, _ = admin
    data, uid = make_user(client, full_name="Searchable Person", services=["b1pay", "b1attend"])
    found = session.get("/api/admin/users", params={"q": "Searchable"}).json()
    assert [u["id"] for u in found["users"]] == [uid]
    detail = session.get(f"/api/admin/users/{uid}").json()
    assert detail["username"] == data["username"] and detail["student"]["university"] == "num"
    assert "embedding" not in str(detail) and "samples" not in detail


def test_edit_user_and_audit_trail(admin, client):  # noqa: F811
    session, admin_uid = admin
    _, uid = make_user(client)
    r = session.patch(f"/api/admin/users/{uid}", json={"full_name": "Renamed Person", "phone": "+97688112233",
                                                      "student": {"university": "muls", "student_id": "ab-1234", "program": "Biology"}})
    assert r.status_code == 200, r.text
    assert r.json()["full_name"] == "Renamed Person" and r.json()["student"]["student_id"] == "AB1234"
    with engine.connect() as conn:
        audited = conn.execute(text("select detail from core.security_events where event = 'admin_user_update' and user_id = :a"),
                               {"a": admin_uid}).scalar()
    assert audited["target"] == uid and "full_name" in audited["fields"]


def test_cannot_suspend_self_and_suspension_ends_sessions(admin, client):  # noqa: F811
    session, admin_uid = admin
    assert session.patch(f"/api/admin/users/{admin_uid}", json={"status": "suspended"}).status_code == 409
    data, uid = make_user(client)
    user = TestClient(app)
    user.post("/api/auth/login", json={"login": data["username"], "password": data["password"]})
    assert user.get("/api/auth/me").status_code == 200
    assert session.patch(f"/api/admin/users/{uid}", json={"status": "suspended"}).status_code == 200
    assert user.get("/api/auth/me").status_code == 401


@needs_data
def test_admin_enrolls_palm_for_user_and_user_can_verify(admin, client):  # noqa: F811
    session, _ = admin
    data, uid = make_user(client)
    samples = [roi("session1", 7, k) for k in range(5)]
    assert session.post(f"/api/admin/users/{uid}/biometric/palm", json={"samples": samples, "consent_confirmed": False}).status_code == 422
    r = session.post(f"/api/admin/users/{uid}/biometric/palm", json={"samples": samples, "consent_confirmed": True})
    assert r.status_code == 200, r.text
    detail = session.get(f"/api/admin/users/{uid}").json()
    assert detail["templates"][0]["modality"] == "palm" and detail["templates"][0]["best_of_samples"] is True
    user = TestClient(app)
    assert user.post("/api/auth/login", json={"login": data["username"], "password": data["password"]}).status_code == 200
    user.post("/api/auth/enroll-session", json={"password": data["password"]})
    same = user.post("/api/biometric/palm/verify", json={"sample": roi("session2", 7, 0)}).json()
    other = user.post("/api/biometric/palm/verify", json={"sample": roi("session2", 300, 0)}).json()
    assert same["matched"] is True and other["matched"] is False
    assert session.delete(f"/api/admin/users/{uid}/biometric/palm").status_code == 200
    assert session.get(f"/api/admin/users/{uid}").json()["templates"] == []


def test_threshold_override_validated_and_applied(admin):
    session, _ = admin
    assert session.put("/api/admin/settings", json={"palm_verify_threshold": 0.1}).status_code == 422
    r = session.put("/api/admin/settings", json={"palm_verify_threshold": 0.6}).json()
    assert r["overrides"] == {"palm_verify_threshold": 0.6} and r["effective"]["mean"][0] == 0.6
    r = session.put("/api/admin/settings", json={"palm_verify_threshold": None}).json()
    assert r["overrides"] == {} and r["effective"]["mean"][0] == r["defaults"]["mean"][0]


def test_overview_trends_and_series(admin):
    session, _ = admin
    overview = session.get("/api/admin/overview").json()
    assert overview["users_7d"] >= 1 and {"checks_7d", "checks_ok_prev_7d", "users_prev_7d"} <= overview.keys()
    days = session.get("/api/admin/series", params={"days": 14}).json()
    assert len(days) == 14 and days[-1]["signups"] >= 1
    assert all({"day", "ok", "failed", "signups"} == row.keys() for row in days)
    assert TestClient(app).get("/api/admin/series").status_code == 401
