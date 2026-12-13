"""B1Pass: buying a pass from the B1Pay wallet (face 1:1, one debit, the pass issued in the same transaction), my passes, the
organizer view and the gate (face 1:N over the event's holders only, one-time tickets spent once).

Face-only (LFW), local Postgres. A face that is not the customer's never pays; the same Idempotency-Key never debits twice.
"""
import uuid

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import text

from app import security
from app.db import engine
from app.main import app

from .test_face import PEOPLE, needs_data as needs_face, photo
from .test_register_palm import body

pytestmark = needs_face
BUSH, POWELL = PEOPLE[0], PEOPLE[1]
ARENA = ("ev-arena", "arena-general", 30000)
FEST_VIP = ("ev-festival", "fest-vip", 150000)
SPORT = ("ev-sport", "sport-monthly", 99000)


@pytest.fixture(scope="module")
def customer():
    """One B1Pay customer with a face enrolled and a PIN; removed afterwards, even on failure."""
    c = TestClient(app)
    data = body(services=["b1pay"], full_name="Test pass Customer", face_consent=True)
    r = c.post("/api/auth/register", json=data)
    assert r.status_code == 201, r.text
    uid = r.json()["user_id"]
    try:
        assert c.post("/api/biometric/face/enroll", json={"samples": [photo(BUSH, k) for k in range(1, 4)]}).status_code == 200
        with engine.begin() as conn:
            conn.execute(text("update core.users set status = 'active' where id = :u"), {"u": uid})
        signed_in = TestClient(app)
        assert signed_in.post("/api/auth/login", json={"login": data["email"], "password": data["password"]}).status_code == 200
        yield signed_in, uid
    finally:
        with engine.begin() as conn:
            conn.execute(text("delete from core.users where id = :u"), {"u": uid})


@pytest.fixture(autouse=True)
def clean(customer):
    _, uid = customer
    security._hits.clear()
    with engine.begin() as conn:
        conn.execute(text("update b1pay.payment_security set failed_pin_attempts = 0, locked_until = null, "
                          "biometric_payment_enabled = true where user_id = :u"), {"u": uid})
        conn.execute(text("delete from b1pass.entries"))
        conn.execute(text("delete from b1pass.passes where user_id = :u"), {"u": uid})
        conn.execute(text("delete from b1pay.transactions where user_id = :u and terminal_id = 'b1pass-web'"), {"u": uid})
        conn.execute(text("update b1pay.wallets set balance = 500000 where user_id = :u"), {"u": uid})
    yield


def balance(uid):
    with engine.connect() as conn:
        return conn.execute(text("select balance from b1pay.wallets where user_id = :u"), {"u": uid}).scalar_one()


def count(uid):
    with engine.connect() as conn:
        return conn.execute(text("select count(*) from b1pay.transactions where user_id = :u and terminal_id = 'b1pass-web'"), {"u": uid}).scalar_one()


def buy(c, ticket=ARENA, person=BUSH, key=None, pin=None, probe=4):
    return c.post("/api/wallet/pass-purchase", json={"event_id": ticket[0], "type_id": ticket[1], "sample": photo(person, probe), "pin": pin},
                  headers={"Idempotency-Key": key or uuid.uuid4().hex})


def passes(uid):
    with engine.connect() as conn:
        return conn.execute(text("select count(*) from b1pass.passes where user_id = :u"), {"u": uid}).scalar_one()


def test_own_face_pays_once_and_shows_in_the_wallet(customer):
    c, uid = customer
    r = buy(c)
    assert r.status_code == 200 and r.json()["status"] == "paid", r.text
    assert r.json()["balance_after"] == 470000 and balance(uid) == 470000 and count(uid) == 1
    first = c.get("/api/wallet").json()["transactions"][0]
    assert first["merchant"]["name"] == "B1Pass · Basketball league game" and first["verification"]["face"] is True
    assert r.json()["pass"]["paid"] == 30000 and passes(uid) == 1


def test_someone_elses_face_never_pays(customer):
    c, uid = customer
    r = buy(c, person=POWELL)
    assert r.json() == {"status": "failed", "reason": "face_mismatch"}
    assert balance(uid) == 500000 and count(uid) == 0 and passes(uid) == 0


def test_same_key_never_debits_twice(customer):
    c, uid = customer
    key = uuid.uuid4().hex
    assert buy(c, key=key).json()["duplicate"] is False
    again = buy(c, key=key).json()
    assert again["status"] == "paid" and again["duplicate"] is True
    assert balance(uid) == 470000 and count(uid) == 1 and passes(uid) == 1
    assert again["pass"]["id"] == buy(c, key=key).json()["pass"]["id"]


def test_large_amount_needs_the_pin(customer):
    c, uid = customer
    assert buy(c, FEST_VIP).json() == {"status": "failed", "reason": "pin_required"}
    assert buy(c, FEST_VIP, pin="1111").json()["reason"] == "pin_incorrect"
    ok = buy(c, FEST_VIP, pin="2580").json()
    assert ok["status"] == "paid" and ok["pin_verified"] is True and balance(uid) == 350000 and passes(uid) == 1


def test_insufficient_balance_and_paused_biometric_pay(customer):
    c, uid = customer
    with engine.begin() as conn:
        conn.execute(text("update b1pay.wallets set balance = 1000 where user_id = :u"), {"u": uid})
    assert buy(c).json() == {"status": "failed", "reason": "insufficient_balance"}
    with engine.begin() as conn:
        conn.execute(text("update b1pay.wallets set balance = 500000 where user_id = :u"), {"u": uid})
        conn.execute(text("update b1pay.payment_security set biometric_payment_enabled = false where user_id = :u"), {"u": uid})
    assert buy(c).json()["reason"] == "biometric_payment_disabled" and count(uid) == 0 and passes(uid) == 0


def test_the_browser_cannot_name_a_price(customer):
    c, uid = customer
    r = c.post("/api/wallet/pass-purchase", json={"event_id": "ev-arena", "type_id": "no-such-type", "sample": photo(BUSH, 4)},
               headers={"Idempotency-Key": uuid.uuid4().hex})
    assert r.status_code == 404 and balance(uid) == 500000


def test_last_ticket_goes_to_one_buyer(customer):
    c, uid = customer
    with engine.begin() as conn:
        conn.execute(text("update b1pass.pass_types set quantity = 1 where id = 'cinema-vip'"))
    try:
        assert buy(c, ("ev-cinema", "cinema-vip", 30000)).json()["status"] == "paid"
        assert buy(c, ("ev-cinema", "cinema-vip", 30000)).json() == {"status": "failed", "reason": "soldout"}
        assert balance(uid) == 470000 and passes(uid) == 1
    finally:
        with engine.begin() as conn:
            conn.execute(text("update b1pass.pass_types set quantity = 30 where id = 'cinema-vip'"))


def test_my_passes_and_the_organizer_view_mask_other_people(customer):
    c, uid = customer
    code = buy(c).json()["pass"]["id"]
    mine = c.get("/api/b1pass/me/passes").json()["passes"]
    assert [p["id"] for p in mine] == [code] and mine[0]["email"] != ""
    org = c.get("/api/b1pass/organizer/org-arena").json()
    row = next(p for p in org["passes"] if p["id"] == code)
    assert row["email"] == "" and "***" in row["holder"]
    assert TestClient(app).get("/api/b1pass/organizer/org-arena").status_code == 401
    assert c.get("/api/b1pass/organizer/org-nope").status_code == 404


def gate(c, person=BUSH, event="ev-arena", where="general", probe=4):
    return c.post("/api/b1pass/gate/identify", json={"event_id": event, "gate": where, "modality": "face", "samples": [photo(person, probe)]}).json()


def test_gate_admits_the_holder_once_and_logs_it(customer):
    c, uid = customer
    buy(c)
    anon = TestClient(app)
    assert gate(anon, where="membership")["reason"] == "wrong_gate"
    first = gate(anon)
    assert first["decision"] == "granted" and first["pass"]["holder"].endswith("***") and first["pass"]["email"] == ""
    second = gate(anon)
    assert second["decision"] == "denied" and second["reason"] == "used"
    log = c.get("/api/b1pass/organizer/org-arena").json()["entries"]
    assert [e["decision"] for e in log[:3]] == ["denied", "granted", "denied"]


def test_gate_searches_only_holders_of_this_event(customer):
    c, uid = customer
    anon = TestClient(app)
    nobody = gate(anon, event="ev-mesa")  # nobody holds a pass for this event: no search at all
    assert nobody["decision"] == "denied" and nobody["reason"] == "unknown" and nobody["holders"] == 0
    buy(c)
    stranger = gate(anon, person=POWELL)  # a face that is not a holder is never admitted
    assert stranger["decision"] == "denied" and stranger["reason"] == "unknown"
    assert gate(anon, event="ev-mesa")["reason"] == "unknown"  # the arena holder is not searched for the MESA event


def test_membership_is_not_spent_at_the_gate(customer):
    c, uid = customer
    buy(c, SPORT)
    anon = TestClient(app)
    assert gate(anon, event="ev-sport", where="membership")["decision"] == "granted"
    assert gate(anon, event="ev-sport", where="membership")["decision"] == "granted"
    assert gate(anon, event="ev-sport", where="general")["reason"] == "wrong_gate"


def test_manual_verification_is_logged_as_manual(customer):
    c, uid = customer
    code = buy(c).json()["pass"]["id"]
    r = c.post("/api/b1pass/gate/manual", json={"event_id": "ev-arena", "gate": "general", "pass_id": code}).json()
    assert r["decision"] == "granted" and r["entry"]["method"] == "manual"
    assert c.post("/api/b1pass/gate/manual", json={"event_id": "ev-arena", "gate": "general", "pass_id": "P-NONE"}).json()["reason"] == "unknown"


def test_signed_out_and_non_member_are_refused():
    anon = TestClient(app)
    r = buy(anon)
    assert r.status_code in (401, 403)
