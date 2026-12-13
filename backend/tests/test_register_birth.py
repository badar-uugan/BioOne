"""Registration can carry an optional B1Care date of birth; it lands in the health profile and nothing else is invented."""
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import text

from app.db import engine
from app.main import app

from .test_register_palm import body


@pytest.fixture(autouse=True)
def fresh_limits():
    """Several accounts are registered here; leave the per-process register limiter empty for the tests after this file."""
    from app import security
    security._hits.clear()
    yield
    security._hits.clear()


def cleanup(uid):
    with engine.begin() as conn:
        conn.execute(text("delete from core.users where id = :u"), {"u": uid})


def test_birth_date_is_saved_to_the_health_profile():
    c = TestClient(app)
    r = c.post("/api/auth/register", json={**body(services=["b1pay"], full_name="Test birth ok"), "b1care_birth_date": "2001-05-17"})
    assert r.status_code == 201, r.text
    uid = r.json()["user_id"]
    try:
        with engine.connect() as conn:
            row = conn.execute(text("select birth_date, blood_type, checkin_consent from b1care.patient_profiles where user_id = :u"), {"u": uid}).one()
        assert row.birth_date.isoformat() == "2001-05-17"
        assert row.blood_type is None and row.checkin_consent is False  # only what was asked; consent to kiosk check-in is never implied
    finally:
        cleanup(uid)


def test_no_birth_date_means_no_profile_row():
    c = TestClient(app)
    r = c.post("/api/auth/register", json=body(services=["b1pay"], full_name="Test birth none"))
    assert r.status_code == 201, r.text
    uid = r.json()["user_id"]
    try:
        with engine.connect() as conn:
            assert conn.execute(text("select count(*) from b1care.patient_profiles where user_id = :u"), {"u": uid}).scalar() == 0
    finally:
        cleanup(uid)


def test_future_or_ancient_birth_date_is_rejected():
    c = TestClient(app)
    for bad in ("2999-01-01", "1800-01-01"):
        r = c.post("/api/auth/register", json={**body(services=["b1pay"], full_name="Test birth bad"), "b1care_birth_date": bad})
        assert r.status_code == 422, (bad, r.text)


def test_sex_and_blood_type_are_saved_when_given_and_validated():
    c = TestClient(app)
    r = c.post("/api/auth/register", json={**body(services=["b1pay"], full_name="Test birth sex"), "b1care_birth_date": "1999-02-03", "b1care_sex": "female", "b1care_blood_type": "O-"})
    assert r.status_code == 201, r.text
    uid = r.json()["user_id"]
    try:
        with engine.connect() as conn:
            row = conn.execute(text("select sex, blood_type from b1care.patient_profiles where user_id = :u"), {"u": uid}).one()
        assert (row.sex, row.blood_type) == ("female", "O-")
    finally:
        cleanup(uid)
    bad = c.post("/api/auth/register", json={**body(services=["b1pay"], full_name="Test birth sex bad"), "b1care_blood_type": "Z+"})
    assert bad.status_code == 422
