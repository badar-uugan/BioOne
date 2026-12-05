"""B1Pay payment sessions: palm 1:N, then face 1:1, then confirm. Real Tongji palms and LFW faces, local Postgres.

Covers the matrix the capstone feedback asks for: right/wrong palm x right/wrong face, unknown user, insufficient
balance, expired and cancelled sessions, duplicate confirms and concurrent debits.
"""
import uuid
from concurrent.futures import ThreadPoolExecutor

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import text

from app import security
from app.config import settings
from app.db import engine
from app.main import app

from bioone_ai.face import infer as face_infer
from bioone_ai.palm import infer as palm_infer  # noqa: F401

from .test_face import PEOPLE, needs_data as needs_face, photo
from .test_register_palm import ROI_DIR, body, needs_data as needs_palm, roi

pytestmark = [needs_palm, needs_face]
TERMINAL = "pos_test"
BUSH, POWELL = PEOPLE[0], PEOPLE[1]
PALM_A, PALM_B, PALM_UNKNOWN = 7, 301, 450  # Tongji palm ids: A and B are enrolled, the third never is


@pytest.fixture(autouse=True)
def clean():
    security._hits.clear()
    yield
    security._hits.clear()
    with engine.begin() as conn:
        conn.execute(text("delete from b1pay.transactions where terminal_id = :t"), {"t": TERMINAL})
        conn.execute(text("delete from b1pay.payment_sessions where terminal_id = :t"), {"t": TERMINAL})


@pytest.fixture(scope="module")
def customers():
    """Two B1Pay customers with palm + face enrolled, a B1Attend-only customer, all removed afterwards (even on failure)."""
    ids = {}
    try:
        for key, palm, person, services in (("a", PALM_A, BUSH, ["b1pay"]), ("b", PALM_B, POWELL, ["b1pay"]),
                                            ("idonly", 12, PEOPLE[2], ["b1attend"])):
            c = TestClient(app)
            r = c.post("/api/auth/register", json=body(services=services, full_name=f"Test {key} Customer", face_consent=True))
            assert r.status_code == 201, r.text
            ids[key] = r.json()["user_id"]
            assert c.post("/api/biometric/palm/enroll", json={"samples": [roi("session1", palm, k) for k in range(4)]}).status_code == 200
            assert c.post("/api/biometric/face/enroll", json={"samples": [photo(person, k) for k in range(1, 4)]}).status_code == 200
        yield ids
    finally:
        with engine.begin() as conn:
            for uid in ids.values():
                conn.execute(text("delete from core.users where id = :u"), {"u": uid})


def balance(uid: str) -> int:
    with engine.connect() as conn:
        return conn.execute(text("select balance from b1pay.wallets where user_id = :u"), {"u": uid}).scalar_one()


def set_balance(uid: str, value: int) -> None:
    with engine.begin() as conn:
        conn.execute(text("update b1pay.wallets set balance = :b where user_id = :u"), {"b": value, "u": uid})


def new_session(amount=8500, terminal=TERMINAL):
    c = TestClient(app)
    r = c.post("/api/payments", json={"terminal_id": terminal, "amount": amount})
    assert r.status_code == 201, r.text
    return c, r.json()["session_id"]


def palm(c, sid, palm_id, probe=3):
    return c.post(f"/api/payments/{sid}/palm", params={"terminal_id": TERMINAL}, json={"samples": [roi("session2", palm_id, probe)]})


def face(c, sid, person, probe=4):
    return c.post(f"/api/payments/{sid}/face", params={"terminal_id": TERMINAL}, json={"sample": photo(person, probe)})


def confirm(c, sid, key=None):
    return c.post(f"/api/payments/{sid}/confirm", json={"terminal_id": TERMINAL}, headers={"Idempotency-Key": key or uuid.uuid4().hex})


def verified_session(amount=8500, palm_id=PALM_A, person=BUSH):
    c, sid = new_session(amount)
    assert palm(c, sid, palm_id).json()["matched"] is True
    assert face(c, sid, person).json()["matched"] is True
    return c, sid


def test_correct_palm_and_correct_face_pays_once(customers):
    set_balance(customers["a"], 50_000)
    c, sid = new_session(8500)
    p = palm(c, sid, PALM_A).json()
    assert p["matched"] is True and p["session"]["status"] == "palm_identified" and p["session"]["customer"] and not p["session"]["customer"].endswith("***")
    assert "user_id" not in p and "user_id" not in p["session"]
    f = face(c, sid, BUSH).json()
    assert f["matched"] is True and f["session"]["status"] == "verified"
    paid = confirm(c, sid).json()
    assert paid["status"] == "paid" and paid["balance_after"] == 41_500 and paid["duplicate"] is False
    assert balance(customers["a"]) == 41_500
    with engine.connect() as conn:
        ledger = conn.execute(text("select amount, kind from b1pay.transactions where session_id = :s"), {"s": sid}).all()
    assert [(r.amount, r.kind) for r in ledger] == [(-8500, "payment")]


def test_correct_palm_wrong_face_does_not_pay(customers):
    set_balance(customers["a"], 50_000)
    c, sid = new_session()
    assert palm(c, sid, PALM_A).json()["matched"] is True
    wrong = face(c, sid, POWELL).json()
    assert wrong["matched"] is False and wrong["reason"] == "face_mismatch"
    assert confirm(c, sid).json() == {"status": "failed", "reason": "verification_incomplete"}
    assert balance(customers["a"]) == 50_000


def test_wrong_palm_correct_face_does_not_pay(customers):
    """The palm identifies B; A's face is then checked against B, never against whoever stands there."""
    set_balance(customers["a"], 50_000)
    set_balance(customers["b"], 50_000)
    c, sid = new_session()
    assert palm(c, sid, PALM_B).json()["matched"] is True
    assert face(c, sid, BUSH).json()["matched"] is False
    assert confirm(c, sid).json()["status"] == "failed"
    assert balance(customers["a"]) == balance(customers["b"]) == 50_000


def test_wrong_palm_and_wrong_face_and_unknown_user(customers):
    c, sid = new_session()
    unknown = palm(c, sid, PALM_UNKNOWN).json()
    assert unknown["matched"] is False and unknown["reason"] == "unknown_user"
    assert face(c, sid, POWELL).status_code == 409  # palm first: no face check without an identified customer
    assert confirm(c, sid).json()["status"] == "failed"


def test_b1attend_only_user_is_not_in_the_payment_gallery(customers):
    c, sid = new_session()
    assert palm(c, sid, 12).json()["matched"] is False


def test_client_cannot_skip_verification(customers):
    set_balance(customers["a"], 50_000)
    c, sid = new_session()
    assert confirm(c, sid).json() == {"status": "failed", "reason": "verification_incomplete"}
    assert balance(customers["a"]) == 50_000


def test_insufficient_balance(customers):
    set_balance(customers["a"], 5_000)
    c, sid = verified_session(8500)
    assert confirm(c, sid).json() == {"status": "failed", "reason": "insufficient_balance"}
    assert balance(customers["a"]) == 5_000


def test_expired_session_is_refused(customers):
    set_balance(customers["a"], 50_000)
    c, sid = verified_session()
    with engine.begin() as conn:
        conn.execute(text("update b1pay.payment_sessions set expires_at = now() - interval '1 second' where id = :i"), {"i": sid})
    assert confirm(c, sid).json() == {"status": "failed", "reason": "session_expired"}
    assert balance(customers["a"]) == 50_000


def test_cancelled_session_cannot_be_paid(customers):
    set_balance(customers["a"], 50_000)
    c, sid = verified_session()
    assert c.post(f"/api/payments/{sid}/cancel", json={"terminal_id": TERMINAL}).json()["status"] == "cancelled"
    assert confirm(c, sid).json()["status"] == "failed"
    assert palm(c, sid, PALM_A).status_code == 409
    assert balance(customers["a"]) == 50_000


def test_duplicate_confirm_same_key_returns_original_and_debits_once(customers):
    set_balance(customers["a"], 50_000)
    c, sid = verified_session(10_000)
    first = confirm(c, sid, "idem-key-0001").json()
    again = confirm(c, sid, "idem-key-0001").json()
    assert first["status"] == again["status"] == "paid" and again["duplicate"] is True
    assert first["transaction_id"] == again["transaction_id"]
    assert balance(customers["a"]) == 40_000
    other_key = confirm(c, sid, "idem-key-0002")
    assert other_key.status_code == 409 and other_key.json()["detail"] == "already_paid"
    assert balance(customers["a"]) == 40_000


def test_concurrent_confirms_on_one_session_pay_once(customers):
    set_balance(customers["a"], 50_000)
    c, sid = verified_session(10_000)
    with ThreadPoolExecutor(8) as pool:
        results = list(pool.map(lambda i: confirm(TestClient(app), sid, f"race-key-{i:04d}"), range(8)))
    assert sum(r.status_code == 200 and r.json()["status"] == "paid" for r in results) == 1
    assert balance(customers["a"]) == 40_000


def test_concurrent_payments_never_overdraw(customers):
    """Two verified sessions of 30,000 against a 50,000 wallet: exactly one can pay."""
    set_balance(customers["a"], 50_000)
    sessions = [verified_session(30_000)[1] for _ in range(2)]
    with ThreadPoolExecutor(2) as pool:
        results = list(pool.map(lambda sid: confirm(TestClient(app), sid).json(), sessions))
    assert sorted(r["status"] for r in results) == ["failed", "paid"]
    assert balance(customers["a"]) == 20_000


def test_terminal_key_is_enforced_when_configured(customers, monkeypatch):
    monkeypatch.setattr(settings, "terminal_key", "secret-terminal")
    assert TestClient(app).post("/api/payments", json={"terminal_id": TERMINAL, "amount": 100}).status_code == 401
    ok = TestClient(app).post("/api/payments", json={"terminal_id": TERMINAL, "amount": 100}, headers={"X-Terminal-Key": "secret-terminal"})
    assert ok.status_code == 201


def test_session_of_another_terminal_is_not_visible(customers):
    c, sid = new_session()
    assert c.get(f"/api/payments/{sid}", params={"terminal_id": "other_terminal"}).status_code == 404


def test_amount_limits():
    c = TestClient(app)
    assert c.post("/api/payments", json={"terminal_id": TERMINAL, "amount": 0}).status_code == 422
    assert c.post("/api/payments", json={"terminal_id": TERMINAL, "amount": -5}).status_code == 422


def test_too_many_palm_attempts_fails_the_session(customers):
    c, sid = new_session()
    for _ in range(settings.max_biometric_attempts):
        assert palm(c, sid, PALM_UNKNOWN).json()["matched"] is False
    assert palm(c, sid, PALM_A).status_code == 429
    assert confirm(c, sid).json()["status"] == "failed"


def test_wallet_dashboard_reads_the_server_ledger(customers):
    set_balance(customers["a"], 50_000)
    with engine.begin() as conn:
        conn.execute(text("update core.users set status = 'active' where id = :u"), {"u": customers["a"]})
    # sign in as customer a (password from body() is fixed)
    with engine.connect() as conn:
        email = conn.execute(text("select email from core.users where id = :u"), {"u": customers["a"]}).scalar_one()
    c = TestClient(app)
    assert c.get("/api/wallet").status_code == 401
    assert c.post("/api/auth/login", json={"login": email, "password": "correct-horse-1"}).status_code == 200
    view = c.get("/api/wallet").json()
    assert view["balance"] == 50_000 and view["demo"] is True
    assert c.post("/api/wallet/topup", json={"amount": 1_000}).json()["balance"] == 51_000
    assert c.post("/api/wallet/topup", json={"amount": 0}).status_code == 422
    assert c.get("/api/wallet").json()["transactions"][0]["kind"] == "topup"


def test_large_payment_needs_the_customers_pin(customers):
    """At or above PIN_THRESHOLD the 4-digit wallet PIN from registration (2580 in body()) is checked on the server."""
    amount = settings.pin_threshold
    set_balance(customers["a"], amount * 2)
    c, sid = verified_session(amount)
    assert c.get(f"/api/payments/{sid}", params={"terminal_id": TERMINAL}).json()["pin_required"] is True
    assert confirm(c, sid).json() == {"status": "failed", "reason": "pin_required"}
    wrong = c.post(f"/api/payments/{sid}/confirm", json={"terminal_id": TERMINAL, "pin": "1357"},
                   headers={"Idempotency-Key": uuid.uuid4().hex}).json()
    assert wrong["reason"] == "pin_incorrect" and wrong["attempts_left"] == settings.max_pin_attempts - 1
    assert balance(customers["a"]) == amount * 2
    paid = c.post(f"/api/payments/{sid}/confirm", json={"terminal_id": TERMINAL, "pin": "2580"},
                  headers={"Idempotency-Key": uuid.uuid4().hex}).json()
    assert paid["status"] == "paid" and balance(customers["a"]) == amount


def test_wrong_pin_three_times_fails_the_session(customers):
    set_balance(customers["a"], settings.pin_threshold * 2)
    c, sid = verified_session(settings.pin_threshold)
    for _ in range(settings.max_pin_attempts):
        last = c.post(f"/api/payments/{sid}/confirm", json={"terminal_id": TERMINAL, "pin": "1357"},
                      headers={"Idempotency-Key": uuid.uuid4().hex}).json()
    assert last == {"status": "failed", "reason": "too_many_pin_attempts"}
    assert c.post(f"/api/payments/{sid}/confirm", json={"terminal_id": TERMINAL, "pin": "2580"},
                  headers={"Idempotency-Key": uuid.uuid4().hex}).json()["status"] == "failed"
    assert balance(customers["a"]) == settings.pin_threshold * 2


def test_small_payment_needs_no_pin(customers):
    set_balance(customers["a"], settings.pin_threshold)
    c, sid = verified_session(settings.pin_threshold - 1)
    assert confirm(c, sid).json()["status"] == "paid"
