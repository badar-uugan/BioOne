"""Later service activation from the profile, B1Pass/B1Care memberships at registration, and the once-a-day biometric change."""
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import text

from app.db import engine
from app.main import app

from .test_register_palm import body

PASSWORD = "correct-horse-1"


@pytest.fixture(autouse=True)
def fresh_limits():
    """These tests register several accounts; leave the per-process limiter empty for the tests after them."""
    from app import security
    security._hits.clear()
    yield
    security._hits.clear()


def cleanup(uid):
    with engine.begin() as conn:
        conn.execute(text("delete from core.users where id = :u"), {"u": uid})


def signed_in(**over):
    c = TestClient(app)
    data = body(**over)
    r = c.post("/api/auth/register", json=data)
    assert r.status_code == 201, r.text
    uid = r.json()["user_id"]
    # Memberships from the palm step are normally created when the template is stored; do it directly here.
    with engine.begin() as conn:
        for s in data["services"]:
            conn.execute(text("insert into core.user_services (user_id, service_id) values (:u, :s) on conflict do nothing"), {"u": uid, "s": s})
    assert c.post("/api/auth/login", json={"login": data["username"], "password": PASSWORD}).status_code == 200
    return c, uid


def services(c):
    return c.get("/api/auth/me").json()["services"]


def test_registration_extras_become_memberships_and_need_b1pay():
    c = TestClient(app)
    r = c.post("/api/auth/register", json={**body(services=["b1attend"]), "extras": ["b1pass"]})
    assert r.status_code == 422 and r.json()["detail"] == "b1pay_required"
    r = c.post("/api/auth/register", json={**body(services=["b1pay"]), "extras": ["b1pass", "b1care"]})
    assert r.status_code == 201, r.text
    uid = r.json()["user_id"]
    try:
        with engine.connect() as conn:
            got = {x[0] for x in conn.execute(text("select service_id from core.user_services where user_id = :u"), {"u": uid})}
        assert {"b1pass", "b1care"} <= got
    finally:
        cleanup(uid)


def test_activate_b1attend_later_needs_password_consent_and_student_profile():
    c, uid = signed_in(services=["b1pay"])
    try:
        attend = {"university": "num", "student_id": "24B1NUM2065", "program": "Computer science"}
        assert c.post("/api/auth/services", json={"service": "b1attend", "password": "wrong-password", "consent": True, "b1attend": attend}).status_code == 401
        assert c.post("/api/auth/services", json={"service": "b1attend", "password": PASSWORD, "consent": False, "b1attend": attend}).status_code == 422
        assert c.post("/api/auth/services", json={"service": "b1attend", "password": PASSWORD, "consent": True}).status_code == 422
        r = c.post("/api/auth/services", json={"service": "b1attend", "password": PASSWORD, "consent": True, "b1attend": attend})
        assert r.status_code == 201, r.text
        assert "b1attend" in r.json()["services"] and r.json()["student"]["student_id"] == "24B1NUM2065"
        assert c.post("/api/auth/services", json={"service": "b1attend", "password": PASSWORD, "consent": True, "b1attend": attend}).status_code == 409
    finally:
        cleanup(uid)


def test_b1care_needs_b1pay_and_saves_the_health_profile():
    c, uid = signed_in(services=["b1attend"])
    try:
        r = c.post("/api/auth/services", json={"service": "b1care", "password": PASSWORD})
        assert r.status_code == 409 and r.json()["detail"] == "b1pay_required"
        r = c.post("/api/auth/services", json={"service": "b1pay", "password": PASSWORD, "consent": True, "pin": "2580"})
        assert r.status_code == 201, r.text
        r = c.post("/api/auth/services", json={"service": "b1care", "password": PASSWORD, "b1care_birth_date": "2001-05-17", "b1care_sex": "female"})
        assert r.status_code == 201 and "b1care" in r.json()["services"]
        with engine.connect() as conn:
            row = conn.execute(text("select birth_date, sex from b1care.patient_profiles where user_id = :u"), {"u": uid}).one()
        assert row.birth_date.isoformat() == "2001-05-17" and row.sex == "female"
        assert c.post("/api/auth/services", json={"service": "b1pass", "password": PASSWORD}).status_code == 201
    finally:
        cleanup(uid)


def test_pay_activation_rejects_an_easy_pin():
    c, uid = signed_in(services=["b1attend"])
    try:
        r = c.post("/api/auth/services", json={"service": "b1pay", "password": PASSWORD, "consent": True, "pin": "1234"})
        assert r.status_code == 422
    finally:
        cleanup(uid)


def test_activation_needs_a_session():
    assert TestClient(app).post("/api/auth/services", json={"service": "b1pass", "password": PASSWORD}).status_code in (401, 403)


def test_biometric_change_is_limited_to_once_a_day_after_the_first_hour():
    c, uid = signed_in(services=["b1pay"])
    try:
        from app.api import biometric_next_change, ensure_change_allowed
        with engine.begin() as conn:
            conn.execute(text("insert into core.biometric_templates (user_id, modality, model_name, model_version, embedding, quality) "
                              "values (:u, 'face', 'x', '1', cast(:e as real[]), 1)"), {"u": uid, "e": [0.0, 1.0]})
        ensure_change_allowed(uid, "face")  # inside the first hour of the account: free
        with engine.begin() as conn:
            conn.execute(text("update core.users set created_at = now() - interval '2 days' where id = :u"), {"u": uid})
            assert biometric_next_change(conn, uid, "face") is not None
        import pytest
        from fastapi import HTTPException
        with pytest.raises(HTTPException) as err:
            ensure_change_allowed(uid, "face")
        assert err.value.status_code == 429 and err.value.detail == "biometric_change_limit"
        ensure_change_allowed(uid, "palm")  # a different modality has its own limit
        with engine.begin() as conn:
            conn.execute(text("update core.biometric_templates set created_at = now() - interval '25 hours' where user_id = :u"), {"u": uid})
        ensure_change_allowed(uid, "face")
        assert "biometric_next_change" in c.get("/api/auth/me").json()
    finally:
        cleanup(uid)
