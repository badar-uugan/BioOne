"""B1Care: booking (no double booking), kiosk check-in (palm / face over today's patients only), the doctor's queue, the
consultation and the medical record, and who may read what.

Face-only (LFW), local Postgres. Appointments for "today" are inserted directly (in the evening, outside any doctor's hours, so leftovers from manual demos cannot clash);
booking itself is tested through the API with a future weekday slot.
"""
from datetime import datetime, timedelta

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import text

from app import b1care, security
from app.db import engine
from app.main import app

from .test_face import PEOPLE, needs_data as needs_face, photo
from .test_register_palm import body

pytestmark = needs_face
BUSH, POWELL, THIRD = PEOPLE[0], PEOPLE[1], PEOPLE[2]
CLINIC = "clinic-bioone"


def make_patient(person, label):
    c = TestClient(app)
    data = body(services=["b1pay"], full_name=f"Test care {label}", face_consent=True)
    r = c.post("/api/auth/register", json=data)
    assert r.status_code == 201, r.text
    uid = r.json()["user_id"]
    assert c.post("/api/biometric/face/enroll", json={"samples": [photo(person, k) for k in range(1, 4)]}).status_code == 200
    with engine.begin() as conn:
        conn.execute(text("update core.users set status = 'active', role = 'admin' where id = :u"), {"u": uid})  # doctor screens are staff-only
    signed_in = TestClient(app)
    assert signed_in.post("/api/auth/login", json={"login": data["email"], "password": data["password"]}).status_code == 200
    return signed_in, uid, person


@pytest.fixture(scope="module")
def people():
    made = [make_patient(BUSH, "A"), make_patient(POWELL, "B"), make_patient(THIRD, "C")]
    try:
        yield made
    finally:
        with engine.begin() as conn:
            for _, uid, _ in made:
                conn.execute(text("delete from core.users where id = :u"), {"u": uid})
            conn.execute(text("delete from b1care.clinics where id = 'clinic-test'"))


@pytest.fixture(autouse=True)
def clean(people):
    security._hits.clear()
    ids = [uid for _, uid, _ in people]
    with engine.begin() as conn:
        conn.execute(text("delete from b1care.appointments where patient_id = any(cast(:i as uuid[]))"), {"i": ids})
        conn.execute(text("delete from b1care.patient_profiles where user_id = any(cast(:i as uuid[]))"), {"i": ids})
        conn.execute(text("delete from b1care.checkin_logs"))
    yield


def consent(client, on=True):
    assert client.put("/api/b1care/profile", json={"checkin_consent": on}).status_code == 200


def today_appointment(uid, doctor="doc-gp", hour=20, minute=0, status="scheduled", clinic=CLINIC, type_id="checkup"):
    start = datetime.combine(b1care.now_local().date(), datetime.min.time(), b1care.LOCAL).replace(hour=hour, minute=minute)
    with engine.begin() as conn:
        return str(conn.execute(text(
            "insert into b1care.appointments (patient_id, doctor_id, clinic_id, type_id, starts_at, ends_at, status, complaint) "
            "values (:u, :d, :c, :t, :s, :e, :st, 'cough') returning id"),
            {"u": uid, "d": doctor, "c": clinic, "t": type_id, "s": start, "e": start + timedelta(minutes=30), "st": status}).scalar_one())


def future_slot(doctor="doc-gp", skip=0):
    day = b1care.now_local().date() + timedelta(days=2)
    while day.weekday() > 4:
        day += timedelta(days=1)
    with engine.connect() as conn:
        free = [s for s in b1care.free_slots(conn, doctor, day) if s["free"]]
    return free[skip]["startsAt"]


def face_identify(photo_person, k=4):
    c = TestClient(app)
    return c.post("/api/b1care/kiosk/identify", json={"clinic_id": CLINIC, "modality": "face", "samples": [photo(photo_person, k)]})


def checkin(token, **extra):
    return TestClient(app).post("/api/b1care/kiosk/checkin", json={"token": token, **extra})


# ---------------------------------------------------------------- booking

def test_booking_appears_and_double_booking_is_refused(people):
    (a, _, _), (b, _, _), _ = people
    slot = future_slot()
    r = a.post("/api/b1care/appointments", json={"doctor_id": "doc-gp", "type_id": "checkup", "starts_at": slot, "complaint": "headache", "consent": True})
    assert r.status_code == 200, r.text
    assert r.json()["appointment"]["status"] == "scheduled"
    assert [x["startsAt"] for x in a.get("/api/b1care/appointments").json()["appointments"]] == [slot]
    # another patient cannot take the same doctor and time
    dup = b.post("/api/b1care/appointments", json={"doctor_id": "doc-gp", "type_id": "checkup", "starts_at": slot})
    assert dup.status_code == 409 and dup.json()["detail"] == "slot_taken"
    # the same patient cannot be with two doctors at the same time
    busy = a.post("/api/b1care/appointments", json={"doctor_id": "doc-internal", "type_id": "checkup", "starts_at": slot})
    assert busy.status_code == 409 and busy.json()["detail"] == "patient_busy"
    # a taken slot is no longer offered
    day = datetime.fromtimestamp(slot / 1000, b1care.LOCAL).date().isoformat()
    offered = TestClient(app).get(f"/api/b1care/slots?doctor_id=doc-gp&day={day}").json()["slots"]
    assert next(s for s in offered if s["startsAt"] == slot)["free"] is False


def test_booking_rules(people):
    (a, _, _), _, _ = people
    assert a.post("/api/b1care/appointments", json={"doctor_id": "doc-gp", "type_id": "eye", "starts_at": future_slot()}).json()["detail"] == "visit_type_not_offered"
    assert a.post("/api/b1care/appointments", json={"doctor_id": "doc-gp", "type_id": "checkup", "starts_at": 1}).status_code == 422
    assert TestClient(app).post("/api/b1care/appointments", json={"doctor_id": "doc-gp", "type_id": "checkup", "starts_at": future_slot()}).status_code == 401


def test_cancel_frees_the_slot(people):
    (a, _, _), (b, _, _), _ = people
    slot = future_slot(skip=3)
    made = a.post("/api/b1care/appointments", json={"doctor_id": "doc-gp", "type_id": "checkup", "starts_at": slot}).json()["appointment"]
    assert a.post(f"/api/b1care/appointments/{made['id']}/cancel").status_code == 200
    assert b.post("/api/b1care/appointments", json={"doctor_id": "doc-gp", "type_id": "checkup", "starts_at": slot}).status_code == 200
    assert b.post(f"/api/b1care/appointments/{made['id']}/cancel").status_code == 404  # not B's appointment


# ---------------------------------------------------------------- kiosk

def test_face_checkin_succeeds_and_the_doctor_queue_updates(people):
    (a, uid, person), _, _ = people
    consent(a)
    appt = today_appointment(uid)
    ident = face_identify(person)
    assert ident.status_code == 200 and ident.json()["state"] == "matched" and ident.json()["needsFace"] is False
    assert "Test" not in ident.json()["name"] or "***" in ident.json()["name"]  # masked
    done = checkin(ident.json()["token"]).json()
    assert done["state"] == "success"
    assert done["appointment"]["queueNo"] >= 1 and done["appointment"]["room"] == "101"
    assert set(done["appointment"]) == {"id", "name", "startsAt", "doctorName", "room", "typeEn", "typeMn", "status", "queueNo"}  # no medical data
    queue = a.get("/api/b1care/doctor/doc-gp/dashboard").json()["appointments"]
    assert [(x["id"], x["status"], x["method"]) for x in queue if x["id"] == appt] == [(appt, "checked_in", "face")]


def test_unknown_patient_and_patient_without_consent_are_not_found(people):
    (a, uid, person), (b, uid_b, person_b), _ = people
    consent(a)
    today_appointment(uid)
    # B has no appointment today: not in the search list, so B's face is unknown
    assert face_identify(person_b).json()["state"] == "unknown"
    # B has an appointment but did not agree to biometric check-in: still unknown
    today_appointment(uid_b, doctor="doc-internal")
    assert face_identify(person_b).json()["state"] == "unknown"
    consent(b)
    assert face_identify(person_b).json()["state"] == "matched"


def test_cancelled_appointment_and_duplicate_checkin(people):
    (a, uid, person), _, _ = people
    consent(a)
    cancelled = today_appointment(uid, status="cancelled")
    assert checkin(face_identify(person).json()["token"]).json()["state"] == "no_appointment"
    with engine.begin() as conn:
        conn.execute(text("update b1care.appointments set status = 'scheduled' where id = :i"), {"i": cancelled})
    assert checkin(face_identify(person).json()["token"]).json()["state"] == "success"
    again = checkin(face_identify(person).json()["token"]).json()
    assert again["state"] == "already_checked_in"
    with engine.connect() as conn:
        reasons = [r.reason for r in conn.execute(text("select reason from b1care.checkin_logs where patient_id = :u and decision = 'denied' order by id"), {"u": uid})]
    assert reasons == ["no_appointment", "already_checked_in"]


def test_several_appointments_ask_which_one(people):
    (a, uid, person), _, _ = people
    consent(a)
    first = today_appointment(uid, hour=20)
    second = today_appointment(uid, doctor="doc-internal", hour=21)
    token = face_identify(person).json()["token"]
    asked = checkin(token).json()
    assert asked["state"] == "choose" and len(asked["appointments"]) == 2
    assert checkin(token, appointment_id=second).json()["state"] == "success"
    with engine.connect() as conn:
        assert conn.execute(text("select status from b1care.appointments where id = :i"), {"i": first}).scalar_one() == "scheduled"


def test_palm_match_needs_the_right_face(people, monkeypatch):
    (a, uid, person), (_, _, other), _ = people
    consent(a)
    today_appointment(uid)

    class Row:
        user_id = uid
    monkeypatch.setattr(b1care, "palm_search", lambda samples, service, pool: {"matched": True, "best": (0.9, Row), "gallery_size": len(pool)})
    ident = TestClient(app).post("/api/b1care/kiosk/identify", json={"clinic_id": CLINIC, "modality": "palm", "samples": ["x"]}).json()
    assert ident["state"] == "matched" and ident["needsFace"] is True
    assert checkin(ident["token"]).status_code == 422  # a palm alone never checks in
    assert checkin(ident["token"], sample=photo(other, 4)).json()["state"] == "verification_failed"
    assert checkin(ident["token"], sample=photo(person, 4)).json()["state"] == "success"


def test_wrong_clinic_is_refused(people):
    (a, uid, _), _, _ = people
    with engine.begin() as conn:
        conn.execute(text("insert into b1care.clinics (id, name) values ('clinic-test', 'Other clinic') on conflict do nothing"))
    elsewhere = today_appointment(uid, clinic="clinic-test")
    got = a.post("/api/b1care/kiosk/manual", json={"clinic_id": CLINIC, "appointment_id": elsewhere}).json()
    assert got["state"] == "wrong_clinic"


def test_manual_reception_checkin_is_logged(people):
    (a, uid, _), _, _ = people
    appt = today_appointment(uid)
    assert TestClient(app).post("/api/b1care/kiosk/manual", json={"clinic_id": CLINIC, "appointment_id": appt}).status_code == 401
    assert a.post("/api/b1care/kiosk/manual", json={"clinic_id": CLINIC, "appointment_id": appt}).json()["state"] == "success"
    with engine.connect() as conn:
        assert conn.execute(text("select method from b1care.checkin_logs where appointment_id = :i and decision = 'granted'"), {"i": appt}).scalar_one() == "manual"


# ---------------------------------------------------------------- consultation and records

def test_consultation_creates_a_record_the_patient_can_read(people):
    (a, uid, person), (b, _, _), _ = people
    consent(a)
    appt = today_appointment(uid)
    checkin(face_identify(person).json()["token"])
    assert a.post(f"/api/b1care/doctor/doc-gp/appointments/{appt}/complete", json={"diagnosis": "x"}).json()["detail"] == "not_in_consultation"
    assert a.post(f"/api/b1care/doctor/doc-internal/appointments/{appt}/start").status_code == 404  # not this doctor's patient
    assert a.post(f"/api/b1care/doctor/doc-gp/appointments/{appt}/start").status_code == 200
    assert a.post(f"/api/b1care/doctor/doc-gp/appointments/{appt}/complete", json={"diagnosis": "   "}).json()["detail"] == "diagnosis_required"
    done = a.post(f"/api/b1care/doctor/doc-gp/appointments/{appt}/complete", json={
        "complaint": "cough", "diagnosis": "Demo diagnosis", "notes": "rest", "followup": "in 2 weeks",
        "prescriptions": [{"medication": "Demo tablet", "dosage": "1 x 2", "instructions": "after food"}]}).json()
    assert done["status"] == "completed"
    records = a.get("/api/b1care/records").json()["records"]
    assert len(records) == 1 and records[0]["diagnosis"] == "Demo diagnosis" and records[0]["prescriptions"][0]["medication"] == "Demo tablet"
    assert a.get("/api/b1care/appointments").json()["appointments"][0]["status"] == "completed"
    # another patient, or nobody, cannot read it
    assert b.get(f"/api/b1care/records/{records[0]['id']}").status_code == 404
    assert TestClient(app).get(f"/api/b1care/records/{records[0]['id']}").status_code == 401
    assert b.get("/api/b1care/records").json()["records"] == []
    with engine.connect() as conn:
        assert conn.execute(text("select count(*) from b1care.record_audit where record_id = :r"), {"r": records[0]["id"]}).scalar_one() == 1
        assert conn.execute(text("select count(*) from b1care.access_logs where action = 'read_record' and actor_id = :u"), {"u": uid}).scalar_one() == 0
    a.get(f"/api/b1care/records/{records[0]['id']}")
    with engine.connect() as conn:
        assert conn.execute(text("select count(*) from b1care.access_logs where action = 'read_record' and actor_id = :u"), {"u": uid}).scalar_one() == 1


def test_one_consultation_at_a_time_and_signed_out_refused(people):
    (a, uid, person), (b, uid_b, person_b), _ = people
    consent(a); consent(b)
    first, second = today_appointment(uid, hour=20), today_appointment(uid_b, hour=20, minute=30)
    for p in (person, person_b):
        checkin(face_identify(p).json()["token"])
    assert a.post(f"/api/b1care/doctor/doc-gp/appointments/{first}/start").status_code == 200
    assert a.post(f"/api/b1care/doctor/doc-gp/appointments/{second}/start").json()["detail"] == "doctor_busy"
    assert TestClient(app).get("/api/b1care/doctor/doc-gp/dashboard").status_code == 401
    assert TestClient(app).get(f"/api/b1care/doctor/doc-gp/appointments/{first}").status_code == 401


def test_profile_is_optional_and_never_invented(people):
    (a, _, _), _, _ = people
    fresh = a.get("/api/b1care/me").json()["profile"]
    assert fresh["bloodType"] is None and fresh["allergies"] is None and fresh["emergencyName"] is None
    saved = a.put("/api/b1care/profile", json={"blood_type": "O+", "allergies": "  "}).json()["profile"]
    assert saved["bloodType"] == "O+" and saved["allergies"] is None


def test_doctor_screens_refuse_ordinary_accounts(people):
    (a, uid, _), _, _ = people
    with engine.begin() as conn:
        conn.execute(text("update core.users set role = 'user' where id = :u"), {"u": uid})
    try:
        assert a.get("/api/b1care/doctor/doc-gp/dashboard").status_code == 403
        assert a.post("/api/b1care/doctor/doc-gp/appointments/x/start").status_code == 403
    finally:
        with engine.begin() as conn:
            conn.execute(text("update core.users set role = 'admin' where id = :u"), {"u": uid})
