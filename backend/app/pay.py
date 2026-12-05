"""B1Pay demo payments: server-side payment sessions, palm 1:N then face 1:1, atomic wallet debit.

Everything that decides money lives here. The browser only sends camera samples and the confirm click: it never says
who the customer is, which checks passed or how much to charge. Demo wallet, fictional money.

State machine (payment_sessions.status):
    created -> palm_identified -> verified -> paid
    created | palm_identified | verified -> cancelled | expired | failed
Authorization to debit: palm_ok AND face_ok AND customer confirmed AND session open AND sufficient balance.
"""
import json
from uuid import UUID

from fastapi import APIRouter, Header, HTTPException, Request
from pydantic import BaseModel, Field
from sqlalchemy import text

from bioone_ai.palm import infer as palm_infer

from .api import easy_pin, ensure_wallet, event, mask_name, palm_search, session_user_id
from .config import settings
from .db import engine
from .face import verify_user_face
from .security import check_password, hash_password, rate_limit

router = APIRouter(prefix="/api/payments")
wallet_router = APIRouter(prefix="/api/wallet")
MERCHANT = "Campus café"
MAX_AMOUNT = 10_000_000
OPEN = ("created", "palm_identified", "verified")


def terminal_guard(request: Request) -> None:
    if settings.terminal_key and request.headers.get("x-terminal-key") != settings.terminal_key:
        raise HTTPException(401, "terminal_key_required")


class SessionBody(BaseModel):
    terminal_id: str = Field(min_length=1, max_length=64)
    amount: int = Field(ge=1, le=MAX_AMOUNT)


class PalmBody(BaseModel):
    samples: list[str] = Field(min_length=1, max_length=3)


class FaceBody(BaseModel):
    sample: str


class ConfirmBody(BaseModel):
    terminal_id: str = Field(min_length=1, max_length=64)


class PayConfirmBody(ConfirmBody):
    pin: str | None = Field(default=None, max_length=8)


def view(row) -> dict:
    return {"session_id": str(row.id), "status": row.status, "amount": row.amount, "currency": row.currency,
            "merchant": row.merchant, "terminal_id": row.terminal_id, "palm_ok": row.palm_ok, "face_ok": row.face_ok,
            # The identified customer sees their full name on the terminal to confirm it is really them.
            "customer": row.full_name if getattr(row, "full_name", None) else None,
            "expires_at": row.expires_epoch, "failure_reason": row.failure_reason,
            "pin_required": row.amount >= settings.pin_threshold}


SELECT = ("select s.*, extract(epoch from s.expires_at) as expires_epoch, (s.expires_at < now()) as is_expired, "
          "u.full_name from b1pay.payment_sessions s left join core.users u on u.id = s.user_id ")


def load(conn, session_id: UUID, terminal_id: str | None = None, lock: bool = False):
    row = conn.execute(text(SELECT + "where s.id = :i" + (" for update of s" if lock else "")), {"i": str(session_id)}).first()
    if row is None or (terminal_id is not None and row.terminal_id != terminal_id):
        raise HTTPException(404, "session_not_found")
    return row


def expire(conn, row):
    """Marks an overdue open session as expired and returns the refreshed row."""
    if row.status in OPEN and row.is_expired:
        conn.execute(text("update b1pay.payment_sessions set status = 'expired', failure_reason = 'session_expired' "
                          "where id = :i"), {"i": str(row.id)})
        return load(conn, row.id)
    return row


def fail(conn, session_id, reason: str) -> None:
    conn.execute(text("update b1pay.payment_sessions set status = 'failed', failure_reason = :r where id = :i "
                      "and status in ('created','palm_identified','verified')"), {"i": str(session_id), "r": reason})


@router.post("", status_code=201)
def create_session(body: SessionBody, request: Request):
    terminal_guard(request)
    rate_limit("pay-create:" + (request.client.host if request.client else "?"), 60)
    with engine.begin() as conn:
        row = conn.execute(text(
            "insert into b1pay.payment_sessions (terminal_id, merchant, amount, expires_at) "
            "values (:t, :m, :a, now() + make_interval(secs => :ttl)) returning id"),
            {"t": body.terminal_id, "m": MERCHANT, "a": body.amount, "ttl": settings.payment_session_ttl_seconds}).one()
        return view(load(conn, row.id))


@router.get("/{session_id}")
def session_status(session_id: UUID, request: Request, terminal_id: str):
    terminal_guard(request)
    with engine.begin() as conn:
        return view(expire(conn, load(conn, session_id, terminal_id)))


@router.post("/{session_id}/palm")
def palm_step(session_id: UUID, body: PalmBody, request: Request, terminal_id: str):
    """Palm 1:N over eligible B1Pay members. A match only stores who was identified; it never moves money."""
    terminal_guard(request)
    rate_limit(f"pay-palm:{session_id}", 20)
    with engine.begin() as conn:
        row = expire(conn, load(conn, session_id, terminal_id, lock=True))
        if row.status not in ("created", "palm_identified"):
            raise HTTPException(409, "session_not_open" if row.status in OPEN else row.failure_reason or row.status)
        if row.palm_attempts >= settings.max_biometric_attempts:
            fail(conn, session_id, "too_many_attempts")
            raise HTTPException(429, "too_many_attempts")
    found = palm_search(body.samples, "b1pay")  # 422 poor_quality does not count as an attempt
    best = found["best"]
    with engine.begin() as conn:
        load(conn, session_id, lock=True)
        if found["matched"]:
            conn.execute(text(
                "update b1pay.payment_sessions set user_id = :u, palm_ok = true, face_ok = false, palm_score = :s, "
                "palm_attempts = palm_attempts + 1, face_attempts = 0, status = 'palm_identified' where id = :i"),
                {"u": str(best[1].user_id), "s": best[0], "i": str(session_id)})
            event(conn, str(best[1].user_id), "pay_palm_identified", "success", {"session": str(session_id)})
        else:
            conn.execute(text(
                "update b1pay.payment_sessions set user_id = null, palm_ok = false, face_ok = false, "
                "palm_attempts = palm_attempts + 1, status = 'created' where id = :i"), {"i": str(session_id)})
            conn.execute(text("insert into core.security_events (event, outcome, detail) values "
                              "('pay_palm_identify', 'failure', cast(:d as jsonb))"),
                         {"d": json.dumps({"best": best[0] if best else None, "runner_up": found["runner_up"],
                                           "threshold": found["threshold"], "gallery": found["gallery_size"]})})
        row = load(conn, session_id)
    out = {"matched": found["matched"], "gallery_size": found["gallery_size"], "threshold": found["threshold"],
           "score": round(best[0], 4) if best else None, "session": view(row)}
    return out if found["matched"] else {**out, "reason": "unknown_user" if (best and best[0] < found["threshold"]) or not best else "ambiguous_match"}


@router.post("/{session_id}/face")
def face_step(session_id: UUID, body: FaceBody, request: Request, terminal_id: str):
    """Face 1:1 against the customer the palm step identified. No face search happens here."""
    terminal_guard(request)
    rate_limit(f"pay-face:{session_id}", 20)
    with engine.begin() as conn:
        row = expire(conn, load(conn, session_id, terminal_id, lock=True))
        if row.status not in ("palm_identified", "verified") or not row.user_id:
            raise HTTPException(409, "palm_required_first" if row.status in OPEN else row.failure_reason or row.status)
        if row.face_attempts >= settings.max_biometric_attempts:
            fail(conn, session_id, "too_many_attempts")
            raise HTTPException(429, "too_many_attempts")
        user_id = str(row.user_id)
    try:
        matched, similarity = verify_user_face(user_id, body.sample)
    except HTTPException as error:
        if error.detail == "not_enrolled":
            with engine.begin() as conn:
                fail(conn, session_id, "face_not_enrolled")
        raise
    with engine.begin() as conn:
        load(conn, session_id, lock=True)
        conn.execute(text(
            "update b1pay.payment_sessions set face_ok = :ok, face_score = :s, face_attempts = face_attempts + 1, "
            "status = case when :ok then 'verified' else 'palm_identified' end where id = :i"),
            {"ok": bool(matched), "s": similarity, "i": str(session_id)})
        event(conn, user_id, "pay_face_verify", "success" if matched else "failure", {"session": str(session_id)})
        row = load(conn, session_id)
    out = {"matched": bool(matched), "score": round(similarity, 4), "session": view(row)}
    return out if matched else {**out, "reason": "face_mismatch"}


@router.post("/{session_id}/confirm")
def confirm(session_id: UUID, body: PayConfirmBody, request: Request, idempotency_key: str = Header(min_length=8, max_length=80)):
    """The customer's explicit approval. Everything is re-read under a row lock; the debit and the ledger row are one transaction."""
    terminal_guard(request)
    rate_limit(f"pay-confirm:{session_id}", 20)
    with engine.begin() as conn:
        row = load(conn, session_id, body.terminal_id, lock=True)
        if row.status == "paid":
            tx = conn.execute(text("select id, balance_after, idempotency_key from b1pay.transactions where session_id = :i"),
                              {"i": str(session_id)}).one()
            if tx.idempotency_key != idempotency_key:
                raise HTTPException(409, "already_paid")
            # Same key again (network retry): hand back the original result, never debit twice.
            return {"status": "paid", "transaction_id": str(tx.id), "amount": row.amount, "customer": row.full_name,
                    "balance_after": tx.balance_after, "duplicate": True}
        row = expire(conn, row)
        if row.status != "verified" or not (row.palm_ok and row.face_ok and row.user_id):
            reason = row.failure_reason or ("verification_incomplete" if row.status in OPEN else row.status)
            return {"status": "failed", "reason": reason}
        ensure_wallet(conn, str(row.user_id))
        wallet_row = conn.execute(text("select balance, pin_hash from b1pay.wallets where user_id = :u for update"),
                                  {"u": str(row.user_id)}).one()
        balance = wallet_row.balance
        if row.amount >= settings.pin_threshold:
            # Step-up for large payments: the customer's own 4-digit PIN, checked here, never in the browser.
            if not wallet_row.pin_hash:
                fail(conn, session_id, "pin_not_set")
                return {"status": "failed", "reason": "pin_not_set"}
            if not body.pin:
                return {"status": "failed", "reason": "pin_required"}
            if not check_password(wallet_row.pin_hash, body.pin):
                attempts = conn.execute(text("update b1pay.payment_sessions set pin_attempts = pin_attempts + 1 "
                                             "where id = :i returning pin_attempts"), {"i": str(session_id)}).scalar_one()
                event(conn, str(row.user_id), "pay_pin", "failure", {"session": str(session_id)})
                if attempts >= settings.max_pin_attempts:
                    fail(conn, session_id, "too_many_pin_attempts")
                    return {"status": "failed", "reason": "too_many_pin_attempts"}
                return {"status": "failed", "reason": "pin_incorrect", "attempts_left": settings.max_pin_attempts - attempts}
        if balance < row.amount:
            fail(conn, session_id, "insufficient_balance")
            return {"status": "failed", "reason": "insufficient_balance"}
        after = conn.execute(text("update b1pay.wallets set balance = balance - :a where user_id = :u returning balance"),
                             {"a": row.amount, "u": str(row.user_id)}).scalar_one()
        tx_id = conn.execute(text(
            "insert into b1pay.transactions (user_id, kind, amount, balance_after, session_id, terminal_id, idempotency_key) "
            "values (:u, 'payment', :a, :b, :s, :t, :k) returning id"),
            {"u": str(row.user_id), "a": -row.amount, "b": after, "s": str(session_id), "t": row.terminal_id,
             "k": idempotency_key}).scalar_one()
        conn.execute(text("update b1pay.payment_sessions set status = 'paid', confirmed_at = now() where id = :i"),
                     {"i": str(session_id)})
        event(conn, str(row.user_id), "pay_confirmed", "success", {"session": str(session_id), "amount": row.amount})
        return {"status": "paid", "transaction_id": str(tx_id), "amount": row.amount, "customer": row.full_name,
                "balance_after": after, "duplicate": False}


@router.post("/{session_id}/cancel")
def cancel(session_id: UUID, body: ConfirmBody, request: Request):
    terminal_guard(request)
    with engine.begin() as conn:
        row = load(conn, session_id, body.terminal_id, lock=True)
        if row.status in OPEN:
            conn.execute(text("update b1pay.payment_sessions set status = 'cancelled', failure_reason = 'cancelled' "
                              "where id = :i"), {"i": str(session_id)})
        return view(load(conn, session_id))


@router.get("/terminal/{terminal_id}/recent")
def recent(terminal_id: str, request: Request):
    terminal_guard(request)
    with engine.connect() as conn:
        rows = conn.execute(text(
            "select t.id, -t.amount as amount, extract(epoch from t.created_at) as at, u.full_name "
            "from b1pay.transactions t join core.users u on u.id = t.user_id "
            "where t.kind = 'payment' and t.terminal_id = :t order by t.created_at desc limit 20"), {"t": terminal_id}).all()
    return [{"id": str(r.id), "amount": r.amount, "customer": mask_name(r.full_name), "created_at": r.at} for r in rows]


# --- Signed-in customer: wallet dashboard (demo money) ---------------------------------------------

class TopUpBody(BaseModel):
    amount: int = Field(ge=1, le=500_000)


def member(conn, request: Request) -> str:
    user_id = session_user_id(request)
    active = conn.execute(text("select 1 from core.user_services where user_id = :u and service_id = 'b1pay' and status = 'active'"),
                          {"u": user_id}).first()
    if not active:
        raise HTTPException(403, "b1pay_not_activated")
    return user_id


@wallet_router.get("")
def wallet(request: Request):
    with engine.begin() as conn:
        user_id = member(conn, request)
        ensure_wallet(conn, user_id)
        wallet_row = conn.execute(text("select balance, pin_hash from b1pay.wallets where user_id = :u"), {"u": user_id}).one()
        balance = wallet_row.balance
        rows = conn.execute(text(
            "select id, kind, amount, balance_after, terminal_id, extract(epoch from created_at) as at "
            "from b1pay.transactions where user_id = :u order by created_at desc limit 50"), {"u": user_id}).all()
    return {"balance": balance, "currency": "MNT", "demo": True, "pin_set": bool(wallet_row.pin_hash),
            "pin_threshold": settings.pin_threshold,
            "transactions": [{"id": str(r.id), "kind": r.kind, "amount": r.amount, "balance_after": r.balance_after,
                              "terminal_id": r.terminal_id, "created_at": r.at} for r in rows]}


@wallet_router.post("/topup")
def top_up(body: TopUpBody, request: Request):
    """Demo top-up of fictional money; there is no card or bank behind it."""
    with engine.begin() as conn:
        user_id = member(conn, request)
        rate_limit("topup:" + user_id, 10)
        ensure_wallet(conn, user_id)
        after = conn.execute(text("update b1pay.wallets set balance = balance + :a where user_id = :u returning balance"),
                             {"a": body.amount, "u": user_id}).scalar_one()
        conn.execute(text("insert into b1pay.transactions (user_id, kind, amount, balance_after) values (:u, 'topup', :a, :b)"),
                     {"u": user_id, "a": body.amount, "b": after})
        event(conn, user_id, "wallet_topup", "success", {"amount": body.amount})
    return {"balance": after}


class PinBody(BaseModel):
    pin: str = Field(pattern=r"^\d{4}$")
    password: str = Field(min_length=1, max_length=128)


@wallet_router.post("/pin")
def set_pin(body: PinBody, request: Request):
    """Set or change the 4-digit payment PIN. Needs the account password, so a stolen session cannot change it."""
    with engine.begin() as conn:
        user_id = member(conn, request)
        rate_limit("pin:" + user_id, 5)
        password_hash = conn.execute(text("select password_hash from core.users where id = :u"), {"u": user_id}).scalar_one()
        if not check_password(password_hash, body.password):
            event(conn, user_id, "wallet_pin_set", "failure")
            raise HTTPException(401, "bad_credentials")
        if easy_pin(body.pin):
            raise HTTPException(422, "pin_too_easy")
        ensure_wallet(conn, user_id)
        conn.execute(text("update b1pay.wallets set pin_hash = :h where user_id = :u"),
                     {"h": hash_password(body.pin), "u": user_id})
        event(conn, user_id, "wallet_pin_set", "success")
    return {"pin_set": True}
