"""B1Pay payment sessions: ONE biometric (palm 1:N or face 1:N), then confirm. Real Tongji palms and LFW faces, local Postgres.

Covers: palm alone, face alone, unknown palm or face, no second biometric after a match, insufficient balance,
expired and cancelled sessions, duplicate confirms and concurrent debits.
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


def merchant_id(slug="campus-cafe") -> str:
    with engine.connect() as conn:
        return str(conn.execute(text("select id from b1pay.merchants where slug = :s"), {"s": slug}).scalar_one())


def reset_security():
    """Wrong-PIN counters, locks and the biometric switch live on the customer: put the test customers back."""
    with engine.begin() as conn:
        conn.execute(text("update b1pay.payment_security set failed_pin_attempts = 0, locked_until = null, "
                          "biometric_payment_enabled = true where user_id in (select id from core.users where full_name like 'Test % Customer')"))


@pytest.fixture(autouse=True)
def clean():
    security._hits.clear()
    reset_security()
    yield
    reset_security()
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


def new_session(amount=8500, terminal=TERMINAL, slug="campus-cafe", **extra):
    c = TestClient(app)
    r = c.post("/api/payments", json={"terminal_id": terminal, "amount": amount, "merchant_id": merchant_id(slug), **extra})
    assert r.status_code == 201, r.text
    return c, r.json()["session_id"]


def palm(c, sid, palm_id, probe=3):
    return c.post(f"/api/payments/{sid}/palm", params={"terminal_id": TERMINAL}, json={"samples": [roi("session2", palm_id, probe)]})


def face(c, sid, person, probe=4):
    return c.post(f"/api/payments/{sid}/face", params={"terminal_id": TERMINAL}, json={"sample": photo(person, probe)})


def confirm(c, sid, key=None):
    return c.post(f"/api/payments/{sid}/confirm", json={"terminal_id": TERMINAL}, headers={"Idempotency-Key": key or uuid.uuid4().hex})


def verified_session(amount=8500, by="palm"):
    c, sid = new_session(amount)
    r = palm(c, sid, PALM_A) if by == "palm" else face(c, sid, BUSH)
    assert r.json()["matched"] is True, r.text
    return c, sid


def ledger(sid):
    with engine.connect() as conn:
        return conn.execute(text("select amount, transaction_type as kind, authentication_method as method, palm_verified, "
                                 "face_verified from b1pay.transactions where session_id = :s"), {"s": sid}).all()


def test_palm_alone_identifies_and_pays_once(customers):
    set_balance(customers["a"], 50_000)
    c, sid = new_session(8500)
    p = palm(c, sid, PALM_A).json()
    assert p["matched"] is True and p["modality"] == "palm" and p["session"]["status"] == "verified"
    assert p["session"]["customer"] and not p["session"]["customer"].endswith("***")
    assert "user_id" not in p and "user_id" not in p["session"]
    paid = confirm(c, sid).json()
    assert paid["status"] == "paid" and paid["method"] == "palm" and paid["balance_after"] == 41_500 and paid["duplicate"] is False
    assert balance(customers["a"]) == 41_500
    assert [(r.amount, r.kind, r.method, r.palm_verified, r.face_verified) for r in ledger(sid)] == [(-8500, "payment", "palm", True, False)]


def test_face_alone_identifies_and_pays_once(customers):
    set_balance(customers["a"], 50_000)
    c, sid = new_session(8500)
    f = face(c, sid, BUSH).json()
    assert f["matched"] is True and f["modality"] == "face" and f["session"]["status"] == "verified"
    assert f["session"]["customer"] == "Test a Customer"
    paid = confirm(c, sid).json()
    assert paid["status"] == "paid" and paid["method"] == "face" and balance(customers["a"]) == 41_500
    assert [(r.method, r.palm_verified, r.face_verified) for r in ledger(sid)] == [("face", False, True)]


def test_face_finds_the_right_customer_not_the_other_one(customers):
    set_balance(customers["a"], 50_000)
    set_balance(customers["b"], 50_000)
    c, sid = new_session()
    assert face(c, sid, POWELL).json()["session"]["customer"] == "Test b Customer"
    assert confirm(c, sid).json()["status"] == "paid"
    assert balance(customers["a"]) == 50_000 and balance(customers["b"]) == 41_500


def test_unknown_palm_and_unknown_face_do_not_pay(customers):
    c, sid = new_session()
    unknown = palm(c, sid, PALM_UNKNOWN).json()
    assert unknown["matched"] is False and unknown["reason"] == "unknown_user" and unknown["session"]["status"] == "created"
    stranger = face(c, sid, PEOPLE[2]).json()  # enrolled only as a B1Attend customer: not in the payment gallery
    assert stranger["matched"] is False
    assert confirm(c, sid).json() == {"status": "failed", "reason": "verification_incomplete"}


def test_no_second_biometric_after_a_match(customers):
    """Once identified, the session cannot be re-pointed to someone else by a second scan."""
    c, sid = verified_session(by="palm")
    assert face(c, sid, POWELL).status_code == 409
    assert palm(c, sid, PALM_B).status_code == 409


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
    assert TestClient(app).post("/api/payments", json={"terminal_id": TERMINAL, "amount": 100, "merchant_id": merchant_id()}).status_code == 401
    ok = TestClient(app).post("/api/payments", json={"terminal_id": TERMINAL, "amount": 100, "merchant_id": merchant_id()}, headers={"X-Terminal-Key": "secret-terminal"})
    assert ok.status_code == 201


def test_session_of_another_terminal_is_not_visible(customers):
    c, sid = new_session()
    assert c.get(f"/api/payments/{sid}", params={"terminal_id": "other_terminal"}).status_code == 404


def test_amount_limits():
    c = TestClient(app)
    assert c.post("/api/payments", json={"terminal_id": TERMINAL, "amount": 0, "merchant_id": merchant_id()}).status_code == 422
    assert c.post("/api/payments", json={"terminal_id": TERMINAL, "amount": -5, "merchant_id": merchant_id()}).status_code == 422


def test_too_many_palm_attempts_fails_the_session(customers):
    c, sid = new_session()
    for _ in range(settings.max_biometric_attempts):
        assert palm(c, sid, PALM_UNKNOWN).json()["matched"] is False
    assert palm(c, sid, PALM_A).status_code == 429
    assert c.get(f"/api/payments/{sid}", params={"terminal_id": TERMINAL}).json()["failure_reason"] == "too_many_attempts"
    assert confirm(c, sid).json()["status"] == "failed"


def test_cancel_during_the_scan_wins(customers, monkeypatch):
    """A session cancelled while the server was matching is not turned back into an identified one."""
    import app.pay as pay_module
    c, sid = new_session()
    real = pay_module.palm_search

    def cancel_then_search(*args):
        c.post(f"/api/payments/{sid}/cancel", json={"terminal_id": TERMINAL})
        return real(*args)
    monkeypatch.setattr(pay_module, "palm_search", cancel_then_search)
    assert palm(c, sid, PALM_A).status_code == 409
    assert c.get(f"/api/payments/{sid}", params={"terminal_id": TERMINAL}).json()["status"] == "cancelled"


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
    assert view["balance"] == 50_000 and view["demo"] is True and "pin_hash" not in str(view)
    assert c.post("/api/wallet/topup", json={"amount": 1_000}).json()["balance"] == 51_000
    assert c.post("/api/wallet/topup", json={"amount": 0}).status_code == 422
    assert c.get("/api/wallet").json()["transactions"][0]["type"] == "topup"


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
    assert last == {"status": "failed", "reason": "too_many_pin_attempts", "locked_seconds": settings.pin_lock_seconds}
    assert c.post(f"/api/payments/{sid}/confirm", json={"terminal_id": TERMINAL, "pin": "2580"},
                  headers={"Idempotency-Key": uuid.uuid4().hex}).json()["status"] == "failed"
    assert balance(customers["a"]) == settings.pin_threshold * 2


def test_small_payment_needs_no_pin(customers):
    set_balance(customers["a"], settings.pin_threshold)
    c, sid = verified_session(settings.pin_threshold - 1)
    assert confirm(c, sid).json()["status"] == "paid"


# --- PIN thresholds, lockout, merchants, biometric switch, dashboard APIs -----------------------------

def pay_with_pin(c, sid, pin):
    return c.post(f"/api/payments/{sid}/confirm", json={"terminal_id": TERMINAL, "pin": pin}, headers={"Idempotency-Key": uuid.uuid4().hex}).json()


def test_threshold_boundaries_are_decided_by_the_server(customers):
    for amount, needs in ((8_500, False), (99_999, False), (100_000, True), (150_000, True)):
        set_balance(customers["a"], 500_000)
        c, sid = new_session(amount)
        assert c.get(f"/api/payments/{sid}", params={"terminal_id": TERMINAL}).json()["pin_required"] is needs
        with engine.begin() as conn:  # keep the cumulative rule out of this check
            conn.execute(text("delete from b1pay.transactions where terminal_id = :t"), {"t": TERMINAL})
    cfg = TestClient(app).get("/api/payments/config").json()
    assert cfg["pin_threshold"] == settings.pin_threshold


def test_150k_payment_with_pin_records_how_it_was_verified(customers):
    set_balance(customers["a"], 500_000)
    c, sid = verified_session(150_000)
    paid = pay_with_pin(c, sid, "2580")
    assert paid["status"] == "paid" and paid["pin_verified"] is True and paid["merchant"] == "Tom N Toms"
    with engine.connect() as conn:
        tx = conn.execute(text("select authentication_method, palm_verified, face_verified, pin_verified, status, wallet_id "
                               "from b1pay.transactions where session_id = :s"), {"s": sid}).one()
    assert (tx.authentication_method, tx.palm_verified, tx.face_verified, tx.pin_verified, tx.status) == ("palm_pin", True, False, True, "completed")
    assert tx.wallet_id is not None


def test_three_wrong_pins_lock_payments_across_sessions(customers):
    set_balance(customers["a"], 500_000)
    c, sid = verified_session(100_000)
    assert pay_with_pin(c, sid, "1357")["attempts_left"] == 2
    assert pay_with_pin(c, sid, "1357")["attempts_left"] == 1
    last = pay_with_pin(c, sid, "1357")
    assert last["reason"] == "too_many_pin_attempts" and last["locked_seconds"] == settings.pin_lock_seconds
    # A brand new checkout does not reset the lock: the palm step already refuses this customer.
    c2, sid2 = new_session(8_500)
    refused = palm(c2, sid2, PALM_A).json()
    assert refused["matched"] is False and refused["reason"] == "pin_locked" and refused["session"]["customer"] is None
    assert balance(customers["a"]) == 500_000


def test_correct_pin_clears_earlier_wrong_guesses(customers):
    set_balance(customers["a"], 500_000)
    c, sid = verified_session(100_000)
    pay_with_pin(c, sid, "1357")
    assert pay_with_pin(c, sid, "2580")["status"] == "paid"
    with engine.connect() as conn:
        assert conn.execute(text("select failed_pin_attempts from b1pay.payment_security where user_id = :u"), {"u": customers["a"]}).scalar_one() == 0


def test_paused_biometric_payment_blocks_checkout(customers):
    set_balance(customers["a"], 50_000)
    with engine.begin() as conn:
        conn.execute(text("update b1pay.payment_security set biometric_payment_enabled = false where user_id = :u"), {"u": customers["a"]})
    for scan in (lambda c, sid: palm(c, sid, PALM_A), lambda c, sid: face(c, sid, BUSH)):
        c, sid = new_session()
        res = scan(c, sid).json()
        assert res["matched"] is False and res["reason"] == "biometric_payment_disabled" and res["session"]["customer"] is None
        assert res["session"]["status"] == "failed"
    assert balance(customers["a"]) == 50_000


def test_pausing_mid_checkout_still_blocks_the_debit(customers):
    set_balance(customers["a"], 50_000)
    c, sid = verified_session()
    with engine.begin() as conn:
        conn.execute(text("update b1pay.payment_security set biometric_payment_enabled = false where user_id = :u"), {"u": customers["a"]})
    assert confirm(c, sid).json() == {"status": "failed", "reason": "biometric_payment_disabled"}
    assert balance(customers["a"]) == 50_000


def test_many_small_payments_add_up_to_a_pin(customers):
    set_balance(customers["a"], 500_000)
    c, sid = verified_session(60_000)
    assert confirm(c, sid).json()["status"] == "paid"
    c, sid = new_session(60_000)
    assert face(c, sid, BUSH).json()["session"]["pin_required"] is True  # 60,000 already paid + 60,000 >= 100,000
    assert confirm(c, sid).json() == {"status": "failed", "reason": "pin_required"}
    assert pay_with_pin(c, sid, "2580")["status"] == "paid"


def test_merchants_come_from_the_server_and_are_snapshotted(customers):
    cfg = TestClient(app).get("/api/payments/config").json()
    assert [m["name"] for m in cfg["merchants"]] == ["CU", "GS25", "Tom N Toms", "Ресторан", "Их дэлгүүр", "Бусад"]
    set_balance(customers["a"], 50_000)
    c, sid = verified_session(8_500)
    paid = confirm(c, sid).json()
    assert paid["merchant"] == "Tom N Toms"
    # unknown merchants are refused
    assert TestClient(app).post("/api/payments", json={"terminal_id": TERMINAL, "amount": 5, "merchant_id": str(uuid.uuid4())}).status_code == 404
    # "Other" is a plain merchant: no typed name, it shows as "Бусад"
    c, sid = new_session(5_000, slug="other")
    assert c.get(f"/api/payments/{sid}", params={"terminal_id": TERMINAL}).json()["merchant"] == "Бусад"


def test_terminal_history_is_filtered_by_merchant(customers):
    set_balance(customers["a"], 100_000)
    c, sid = verified_session(8_500)
    assert confirm(c, sid).json()["status"] == "paid"
    c, sid = verified_session(9_000)
    cu = merchant_id("cu")
    with engine.begin() as conn:
        conn.execute(text("update b1pay.payment_sessions set merchant_id = :m, merchant = 'CU' where id = :i"), {"m": cu, "i": sid})
    assert confirm(c, sid).json()["status"] == "paid"
    only_cu = TestClient(app).get(f"/api/payments/terminal/{TERMINAL}/recent", params={"merchant_id": cu}).json()
    assert [r["amount"] for r in only_cu] == [9_000]
    assert len(TestClient(app).get(f"/api/payments/terminal/{TERMINAL}/recent").json()) == 2


def signed_in(uid: str) -> TestClient:
    with engine.connect() as conn:
        email = conn.execute(text("select email from core.users where id = :u"), {"u": uid}).scalar_one()
    c = TestClient(app)
    assert c.post("/api/auth/login", json={"login": email, "password": "correct-horse-1"}).status_code == 200
    return c


def test_dashboard_history_detail_and_finance_use_the_real_ledger(customers):
    set_balance(customers["a"], 100_000)
    c, sid = verified_session(8_500)
    assert confirm(c, sid).json()["status"] == "paid"
    me = signed_in(customers["a"])
    expense = me.get("/api/wallet/transactions", params={"type": "expense"}).json()["transactions"]
    assert expense[0]["amount"] == -8_500 and expense[0]["merchant"]["name"] == "Tom N Toms"
    assert all(t["amount"] < 0 for t in expense)
    assert me.get("/api/wallet/transactions", params={"q": "tom n"}).json()["transactions"]
    assert me.get("/api/wallet/transactions", params={"q": "zzzz-none"}).json()["transactions"] == []
    detail = me.get(f"/api/wallet/transactions/{expense[0]['id']}").json()
    assert detail["verification"] == {"method": "palm", "palm": True, "face": False, "pin": False}
    assert "score" not in str(detail) and "embedding" not in str(detail)
    other = signed_in(customers["b"])
    assert other.get(f"/api/wallet/transactions/{expense[0]['id']}").status_code == 404
    fin = me.get("/api/wallet/finance").json()
    assert fin["spent_today"] >= 8_500 and fin["spent_month"] >= 8_500 and len(fin["daily"]) == 14
    assert sum(g["spent"] for g in fin["categories"]) == fin["spent_month"]
    assert next(g for g in fin["categories"] if g["group"] == "coffee")["spent"] >= 8_500


def test_security_settings_need_the_password(customers):
    me = signed_in(customers["a"])
    assert me.post("/api/wallet/biometric-payment", json={"enabled": False, "password": "wrong"}).status_code == 401
    assert me.get("/api/wallet/security").json()["biometric_payment_enabled"] is True
    off = me.post("/api/wallet/biometric-payment", json={"enabled": False, "password": "correct-horse-1"}).json()
    assert off["biometric_payment_enabled"] is False and off["biometrics"]["palm"]["enrolled"] is True
    assert me.post("/api/wallet/pin", json={"pin": "4826", "password": "wrong"}).status_code == 401
    assert me.post("/api/wallet/pin", json={"pin": "12345", "password": "correct-horse-1"}).status_code == 422  # 4 digits only
    assert me.post("/api/wallet/pin", json={"pin": "1111", "password": "correct-horse-1"}).status_code == 422  # too easy
    assert TestClient(app).get("/api/wallet/finance").status_code == 401


def test_password_change_needs_the_current_password_and_ends_other_sessions(customers):
    first, second = signed_in(customers["b"]), signed_in(customers["b"])
    assert first.post("/api/auth/password", json={"current": "wrong", "new": "another-pass-9"}).status_code == 401
    assert first.post("/api/auth/password", json={"current": "correct-horse-1", "new": "short"}).status_code == 422
    assert first.post("/api/auth/password", json={"current": "correct-horse-1", "new": "another-pass-9"}).status_code == 200
    assert first.get("/api/wallet").status_code == 200  # this session stays
    assert second.get("/api/wallet").status_code == 401  # the other one was signed out
    # put the shared test password back for the other tests
    assert first.post("/api/auth/password", json={"current": "another-pass-9", "new": "correct-horse-1"}).status_code == 200
