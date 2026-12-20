"""B1Pay demo payments: server-side payment sessions, ONE biometric (palm 1:N or face 1:N), atomic wallet debit.

Everything that decides money lives here. The browser only sends camera samples and the confirm click: it never says
who the customer is, which checks passed or how much to charge. Demo wallet, fictional money.

State machine (payment_sessions.status; 'palm_identified' only exists on sessions from the older two-step flow):
    created -> verified -> paid
    created | verified -> cancelled | expired | failed
Authorization to debit: (palm_ok OR face_ok) AND customer confirmed AND session open AND sufficient balance
AND biometric payment switched on AND not PIN-locked AND (PIN correct when the server says a PIN is needed).
A face match never pays by itself: the terminal asks the customer to tap "Pay" (a face can be in view by accident).

Round trips: the hosted database is ~0.35 s away per statement, so each step writes with one statement where it can
(data-modifying CTEs) instead of update + reload + event insert.
"""
import json
from datetime import date
from uuid import UUID

from fastapi import APIRouter, Header, HTTPException, Request
from pydantic import BaseModel, Field
from sqlalchemy import text

from bioone_ai.face import infer as face_infer
from bioone_ai.palm import infer as palm_infer

from .b1pass import issue_pass, pass_by_tx, sold_out
from .api import easy_pin, ensure_wallet, event, mask_name, palm_search, session_user_id
from .config import settings
from .db import engine
from .face import face_search, verify_user_face
from .security import check_password, hash_password, rate_limit

router = APIRouter(prefix="/api/payments")
wallet_router = APIRouter(prefix="/api/wallet")
MAX_AMOUNT = 10_000_000
TZ = "Asia/Ulaanbaatar"  # "today", "this week" and "this month" follow the customer's clock, not UTC
CATEGORIES = ("coffee", "grocery", "restaurant", "retail", "service", "other")
# The finance page shows five groups; groceries and restaurants share one.
FINANCE_GROUP = {"coffee": "coffee", "grocery": "food", "restaurant": "food", "retail": "retail", "service": "service", "other": "other"}
OPEN = ("created", "palm_identified", "verified")


def terminal_guard(request: Request) -> None:
    if settings.terminal_key and request.headers.get("x-terminal-key") != settings.terminal_key:
        raise HTTPException(401, "terminal_key_required")


class SessionBody(BaseModel):
    terminal_id: str = Field(min_length=1, max_length=64)
    amount: int = Field(ge=1, le=MAX_AMOUNT)
    merchant_id: UUID


class PalmBody(BaseModel):
    samples: list[str] = Field(min_length=1, max_length=3)


class FaceBody(BaseModel):
    sample: str


class ConfirmBody(BaseModel):
    terminal_id: str = Field(min_length=1, max_length=64)


class PayConfirmBody(ConfirmBody):
    pin: str | None = Field(default=None, max_length=8)


def pin_needed(conn, user_id, amount: int) -> bool:
    """The one place that decides whether a PIN is asked. At or above the threshold, or when recent PIN-less payments
    add up to it (so many small payments cannot walk around the limit)."""
    if amount >= settings.pin_threshold:
        return True
    if user_id is None or settings.pin_cumulative_window_seconds <= 0:
        return False
    recent = conn.execute(text(
        "select coalesce(sum(-amount), 0) from b1pay.transactions where user_id = :u and transaction_type = 'payment' "
        "and status = 'completed' and not pin_verified and created_at > now() - make_interval(secs => :w) "
        # A payment that did use the PIN starts the count again: the customer has just proven it.
        "and created_at > coalesce((select max(created_at) from b1pay.transactions where user_id = :u "
        "and transaction_type = 'payment' and status = 'completed' and pin_verified), '-infinity')"),
        {"u": str(user_id), "w": settings.pin_cumulative_window_seconds}).scalar_one()
    return recent + amount >= settings.pin_threshold


def view(conn, row) -> dict:
    return {"session_id": str(row.id), "status": row.status, "amount": row.amount, "currency": row.currency,
            "merchant": row.merchant, "merchant_id": str(row.merchant_id) if row.merchant_id else None,
            "merchant_category": row.merchant_category, "terminal_id": row.terminal_id,
            "palm_ok": row.palm_ok, "face_ok": row.face_ok,
            # The identified customer sees their full name on the terminal to confirm it is really them.
            "customer": row.full_name if getattr(row, "full_name", None) else None,
            "expires_at": row.expires_epoch, "failure_reason": row.failure_reason,
            "pin_required": pin_needed(conn, row.user_id, row.amount)}


COLS = "s.*, extract(epoch from s.expires_at) as expires_epoch, (s.expires_at < now()) as is_expired, u.full_name"
SELECT = f"select {COLS} from b1pay.payment_sessions s left join core.users u on u.id = s.user_id "
FROM_CTE = f" select {COLS} from s left join core.users u on u.id = s.user_id"  # after a CTE named s
EVENT_CTE = ("e as (insert into core.security_events (user_id, event, outcome, detail) "
             "values (cast(:eu as uuid), :en, :eo, cast(:ed as jsonb)))")


def step_write(conn, session_id, set_sql: str, params: dict, ev: tuple):
    """Updates a still-open, unexpired 'created' session, logs ev = (user_id, event, outcome, detail) and returns the
    refreshed row: one statement. None when the session was cancelled or expired while the camera was working."""
    return conn.execute(text(
        f"with s as (update b1pay.payment_sessions set {set_sql} where id = :i and status = 'created' "
        f"and expires_at > now() returning *), {EVENT_CTE}" + FROM_CTE),
        {**params, "i": str(session_id), "eu": ev[0], "en": ev[1], "eo": ev[2], "ed": json.dumps(ev[3])}).first()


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


@router.get("/config")
def config(request: Request):
    """What the POS needs to start: the demo merchants and the PIN threshold (so the limit lives only on the server)."""
    terminal_guard(request)
    with engine.connect() as conn:
        rows = conn.execute(text("select id, slug, name, category, logo_url from b1pay.merchants "
                                 "where is_active order by sort_order, name")).all()
    return {"pin_threshold": settings.pin_threshold, "max_amount": MAX_AMOUNT, "categories": list(CATEGORIES),
            "merchants": [{"id": str(r.id), "slug": r.slug, "name": r.name, "category": r.category,
                           "logo_url": r.logo_url} for r in rows]}


@router.post("", status_code=201)
def create_session(body: SessionBody, request: Request):
    terminal_guard(request)
    rate_limit("pay-create:" + (request.client.host if request.client else "?"), 60)
    with engine.begin() as conn:
        # The merchant name and category are copied from the server's list (the browser never sends them).
        row = conn.execute(text(
            "with m as (select id, name, category from b1pay.merchants where id = cast(:mi as uuid) and is_active), "
            "s as (insert into b1pay.payment_sessions (terminal_id, merchant, merchant_id, merchant_category, amount, expires_at) "
            "select cast(:t as text), m.name, m.id, m.category, cast(:a as bigint), now() + make_interval(secs => :ttl) "
            "from m returning *)" + FROM_CTE),
            {"t": body.terminal_id, "mi": str(body.merchant_id), "a": body.amount,
             "ttl": settings.payment_session_ttl_seconds}).first()
        if row is None:
            raise HTTPException(404, "merchant_not_found")
        return view(conn, row)


@router.get("/{session_id}")
def session_status(session_id: UUID, request: Request, terminal_id: str):
    terminal_guard(request)
    with engine.begin() as conn:
        return view(conn, expire(conn, load(conn, session_id, terminal_id)))


def blocked_reason(conn, user_id: str) -> str | None:
    """Why this customer cannot pay by biometrics right now: switched off by them, or locked after wrong PINs."""
    sec = conn.execute(text("select biometric_payment_enabled as on_, locked_until > now() as locked "
                            "from b1pay.payment_security where user_id = :u"), {"u": user_id}).first()
    if sec is None:
        return None
    if not sec.on_:
        return "biometric_payment_disabled"
    if sec.locked:
        return "pin_locked"
    return None


def identify_step(session_id: UUID, terminal_id: str, modality: str, search) -> dict:
    """One biometric, 1:N over eligible B1Pay members. A match stores who was identified; it never moves money."""
    counter = f"{modality}_attempts"
    with engine.begin() as conn:
        row = expire(conn, load(conn, session_id, terminal_id, lock=True))
        if row.status != "created":
            raise HTTPException(409, "session_not_open" if row.status in OPEN else row.failure_reason or row.status)
        too_many = getattr(row, counter) >= settings.max_biometric_attempts
        if too_many:
            fail(conn, session_id, "too_many_attempts")
    if too_many:  # raised after the commit, so the failed status is kept
        raise HTTPException(429, "too_many_attempts")
    found = search()  # 422 for a bad image: does not count as an attempt
    best = found["best"]
    user = str(best[1].user_id) if found["matched"] else None
    detail = {"session": str(session_id)}
    with engine.begin() as conn:
        blocked = blocked_reason(conn, user) if user else None
        if blocked:
            # The customer paused biometric payment (or is PIN-locked): end the checkout and show no name.
            row = step_write(conn, session_id, "status = 'failed', failure_reason = :r", {"r": blocked},
                             (user, "pay_blocked", "failure", {**detail, "reason": blocked}))
        elif user:
            row = step_write(conn, session_id,
                             f"user_id = cast(:u as uuid), palm_ok = :p, face_ok = :f, {modality}_score = :s, "
                             f"{counter} = {counter} + 1, status = 'verified'",
                             {"u": user, "p": modality == "palm", "f": modality == "face", "s": best[0]},
                             (user, f"pay_{modality}_identified", "success", detail))
        else:
            row = step_write(conn, session_id, f"user_id = null, palm_ok = false, face_ok = false, {counter} = {counter} + 1",
                             {}, (None, f"pay_{modality}_identify", "failure",
                                  {"best": best[0] if best else None, "runner_up": found["runner_up"],
                                   "threshold": found["threshold"], "gallery": found["gallery_size"]}))
        if row is None:
            raise HTTPException(409, "session_not_open")
        out_session = view(conn, row)
    matched = user is not None and not blocked
    out = {"matched": matched, "modality": modality, "gallery_size": found["gallery_size"], "threshold": found["threshold"],
           "score": round(best[0], 4) if best else None, "session": out_session}
    if blocked:
        return {**out, "reason": blocked}
    return out if matched else {**out, "reason": "unknown_user" if (best and best[0] < found["threshold"]) or not best else "ambiguous_match"}


@router.post("/{session_id}/palm")
def palm_step(session_id: UUID, body: PalmBody, request: Request, terminal_id: str):
    terminal_guard(request)
    rate_limit(f"pay-palm:{session_id}", 20)
    return identify_step(session_id, terminal_id, "palm", lambda: palm_search(body.samples, "b1pay"))


@router.post("/{session_id}/face")
def face_step(session_id: UUID, body: FaceBody, request: Request, terminal_id: str):
    terminal_guard(request)
    rate_limit(f"pay-face:{session_id}", 20)
    return identify_step(session_id, terminal_id, "face", lambda: face_search([body.sample], "b1pay"))


def receipt(row, tx_id, balance_after: int, pin_used: bool, duplicate: bool) -> dict:
    return {"status": "paid", "transaction_id": str(tx_id), "amount": row.amount, "customer": row.full_name,
            "merchant": row.merchant, "merchant_category": row.merchant_category, "pin_verified": pin_used,
            "method": "palm" if row.palm_ok else "face",
            "balance_after": balance_after, "duplicate": duplicate}


WALLET_SECURITY = (
    "select w.id, w.balance, p.pin_hash, p.biometric_payment_enabled as on_, coalesce(p.locked_until > now(), false) as locked, "
    "(p.failed_pin_attempts > 0 or p.locked_until is not null) as dirty from b1pay.wallets w "
    "join b1pay.payment_security p on p.user_id = w.user_id where w.user_id = :u for update")


@router.post("/{session_id}/confirm")
def confirm(session_id: UUID, body: PayConfirmBody, request: Request, idempotency_key: str = Header(min_length=8, max_length=80)):
    """The customer's explicit approval. Everything is re-read under a row lock; the debit and the ledger row are one transaction."""
    terminal_guard(request)
    rate_limit(f"pay-confirm:{session_id}", 20)
    with engine.begin() as conn:
        row = load(conn, session_id, body.terminal_id, lock=True)
        if row.status == "paid":
            tx = conn.execute(text("select id, balance_after, idempotency_key, pin_verified from b1pay.transactions "
                                   "where session_id = :i"), {"i": str(session_id)}).one()
            if tx.idempotency_key != idempotency_key:
                raise HTTPException(409, "already_paid")
            # Same key again (network retry): hand back the original result, never debit twice.
            return receipt(row, tx.id, tx.balance_after, tx.pin_verified, True)
        row = expire(conn, row)
        if row.status != "verified" or not ((row.palm_ok or row.face_ok) and row.user_id):
            reason = row.failure_reason or ("verification_incomplete" if row.status in OPEN else row.status)
            return {"status": "failed", "reason": reason}
        user_id = str(row.user_id)
        # Wallet and payment security in one locked read; created only if this account somehow has none yet.
        sec = conn.execute(text(WALLET_SECURITY), {"u": user_id}).first()
        if sec is None:
            ensure_wallet(conn, user_id)
            sec = conn.execute(text(WALLET_SECURITY), {"u": user_id}).one()
        # Checked again here: the customer may have paused biometric payment since the palm step.
        if not sec.on_ or sec.locked:
            reason = "biometric_payment_disabled" if not sec.on_ else "pin_locked"
            fail(conn, session_id, reason)
            return {"status": "failed", "reason": reason}
        pin_used = pin_needed(conn, user_id, row.amount)
        if pin_used:
            # Step-up: the customer's own 4-digit PIN, checked here, never in the browser.
            if not sec.pin_hash:
                fail(conn, session_id, "pin_not_set")
                return {"status": "failed", "reason": "pin_not_set"}
            if not body.pin:
                return {"status": "failed", "reason": "pin_required"}
            if not check_password(sec.pin_hash, body.pin):
                conn.execute(text("update b1pay.payment_sessions set pin_attempts = pin_attempts + 1 where id = :i"),
                             {"i": str(session_id)})
                # The counter lives on the customer, so opening a new checkout does not reset the guesses.
                wrong = conn.execute(text("update b1pay.payment_security set failed_pin_attempts = failed_pin_attempts + 1, "
                                          "updated_at = now() where user_id = :u returning failed_pin_attempts"),
                                     {"u": user_id}).scalar_one()
                event(conn, user_id, "pay_pin", "failure", {"session": str(session_id)})
                if wrong >= settings.max_pin_attempts:
                    conn.execute(text("update b1pay.payment_security set failed_pin_attempts = 0, "
                                      "locked_until = now() + make_interval(secs => :l) where user_id = :u"),
                                 {"u": user_id, "l": settings.pin_lock_seconds})
                    fail(conn, session_id, "too_many_pin_attempts")
                    event(conn, user_id, "pay_locked", "failure", {"seconds": settings.pin_lock_seconds})
                    return {"status": "failed", "reason": "too_many_pin_attempts", "locked_seconds": settings.pin_lock_seconds}
                return {"status": "failed", "reason": "pin_incorrect", "attempts_left": settings.max_pin_attempts - wrong}
        if sec.balance < row.amount:
            fail(conn, session_id, "insufficient_balance")
            return {"status": "failed", "reason": "insufficient_balance"}
        if sec.dirty:
            conn.execute(text("update b1pay.payment_security set failed_pin_attempts = 0, locked_until = null where user_id = :u"),
                         {"u": user_id})
        method = ("palm" if row.palm_ok else "face") + ("_pin" if pin_used else "")
        # Debit, ledger row, session status and audit event: one statement, inside this transaction.
        tx = conn.execute(text(
            "with w as (update b1pay.wallets set balance = balance - :a, updated_at = now() where user_id = cast(:u as uuid) "
            "returning id, balance), "
            "t as (insert into b1pay.transactions (user_id, wallet_id, transaction_type, amount, balance_after, session_id, "
            "terminal_id, idempotency_key, merchant_id, merchant_name, merchant_category, authentication_method, palm_verified, "
            "face_verified, pin_verified, status, completed_at) "
            "select cast(:u as uuid), w.id, 'payment', -cast(:a as bigint), w.balance, cast(:s as uuid), cast(:t as text), "
            "cast(:k as text), cast(:mi as uuid), cast(:mn as text), cast(:mc as text), cast(:am as text), cast(:pv as boolean), "
            "cast(:fv as boolean), cast(:pin as boolean), 'completed', now() from w returning id), "
            "s as (update b1pay.payment_sessions set status = 'paid', confirmed_at = now() where id = cast(:s as uuid)), "
            f"{EVENT_CTE} select t.id, w.balance from t, w"),
            {"u": user_id, "a": row.amount, "s": str(session_id), "t": row.terminal_id, "k": idempotency_key,
             "mi": str(row.merchant_id) if row.merchant_id else None, "mn": row.merchant, "mc": row.merchant_category,
             "am": method, "pv": bool(row.palm_ok), "fv": bool(row.face_ok), "pin": pin_used,
             "eu": user_id, "en": "pay_confirmed", "eo": "success",
             "ed": json.dumps({"session": str(session_id), "amount": row.amount})}).one()
        return receipt(row, tx.id, tx.balance, pin_used, False)


@router.post("/{session_id}/cancel")
def cancel(session_id: UUID, body: ConfirmBody, request: Request):
    terminal_guard(request)
    with engine.begin() as conn:
        row = load(conn, session_id, body.terminal_id, lock=True)
        if row.status in OPEN:
            conn.execute(text("update b1pay.payment_sessions set status = 'cancelled', failure_reason = 'cancelled' "
                              "where id = :i"), {"i": str(session_id)})
        return view(conn, load(conn, session_id))


@router.get("/terminal/{terminal_id}/recent")
def recent(terminal_id: str, request: Request, merchant_id: UUID | None = None):
    """The terminal's latest payments, optionally for one merchant ."""
    terminal_guard(request)
    with engine.connect() as conn:
        rows = conn.execute(text(
            "select t.id, -t.amount as amount, extract(epoch from t.created_at) as at, u.full_name, t.merchant_name "
            "from b1pay.transactions t join core.users u on u.id = t.user_id "
            "where t.transaction_type = 'payment' and t.terminal_id = :t "
            "and (cast(:m as uuid) is null or t.merchant_id = :m)"
            "order by t.created_at desc limit 20"),
            {"t": terminal_id, "m": str(merchant_id) if merchant_id else None}).all()
    return [{"id": str(r.id), "amount": r.amount, "customer": mask_name(r.full_name), "merchant": r.merchant_name,
             "created_at": r.at} for r in rows]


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


TX_COLUMNS = ("select id, transaction_type, amount, balance_after, merchant_id, merchant_name, merchant_category, status, "
              "authentication_method, palm_verified, face_verified, pin_verified, terminal_id, "
              "extract(epoch from created_at) as at, extract(epoch from completed_at) as done from b1pay.transactions ")


def tx_view(r) -> dict:
    """What a customer may see about a payment. No scores, vectors or other model internals."""
    return {"id": str(r.id), "type": r.transaction_type, "amount": r.amount, "balance_after": r.balance_after,
            "merchant": {"id": str(r.merchant_id) if r.merchant_id else None, "name": r.merchant_name,
                         "category": r.merchant_category} if r.merchant_name else None,
            "status": r.status, "created_at": r.at, "completed_at": r.done,
            "verification": {"method": r.authentication_method, "palm": r.palm_verified, "face": r.face_verified,
                             "pin": r.pin_verified}}


def biometric_status(conn, user_id: str) -> dict:
    out = {}
    for modality, name in (("palm", palm_infer.MODEL_NAME), ("face", face_infer.MODEL_NAME)):
        at = conn.execute(text("select max(extract(epoch from created_at)) from core.biometric_templates where user_id = :u "
                               "and modality = :m and state = 'active' and model_name = :n"),
                          {"u": user_id, "m": modality, "n": name}).scalar()
        out[modality] = {"enrolled": at is not None, "updated_at": at}
    return out


def security_view(conn, user_id: str) -> dict:
    sec = conn.execute(text("select pin_hash is not null as pin_set, biometric_payment_enabled as enabled, "
                            "extract(epoch from locked_until) as locked_until, locked_until > now() as locked, "
                            "extract(epoch from updated_at) as at from b1pay.payment_security where user_id = :u"),
                       {"u": user_id}).one()
    return {"pin_set": sec.pin_set, "biometric_payment_enabled": sec.enabled,
            "locked_until": sec.locked_until if sec.locked else None, "pin_threshold": settings.pin_threshold,
            "updated_at": sec.at, "biometrics": biometric_status(conn, user_id)}


@wallet_router.get("")
def wallet(request: Request):
    with engine.begin() as conn:
        user_id = member(conn, request)
        ensure_wallet(conn, user_id)
        w = conn.execute(text("select balance, currency from b1pay.wallets where user_id = :u"), {"u": user_id}).one()
        month = conn.execute(text(
            "select coalesce(sum(amount) filter (where amount > 0), 0) as income, coalesce(sum(-amount) filter (where amount < 0), 0) as spent "
            "from b1pay.transactions where user_id = :u and status = 'completed' "
            "and date_trunc('month', created_at at time zone :tz) = date_trunc('month', now() at time zone :tz)"),
            {"u": user_id, "tz": TZ}).one()
        rows = conn.execute(text(TX_COLUMNS + "where user_id = :u order by created_at desc limit 20"), {"u": user_id}).all()
        security = security_view(conn, user_id)
    return {"balance": w.balance, "currency": w.currency, "demo": True, "month_income": month.income,
            "month_expense": month.spent, "security": security, "transactions": [tx_view(r) for r in rows]}


@wallet_router.get("/transactions")
def transactions(request: Request, type: str | None = None, q: str | None = None, date_from: date | None = None,
                 date_to: date | None = None, limit: int = 50, offset: int = 0):
    """The customer's full history. type: income | expense. q matches the merchant name. Dates are the customer's local days."""
    with engine.connect() as conn:
        user_id = member(conn, request)
        where = "where user_id = :u and status = 'completed'"
        args: dict = {"u": user_id, "tz": TZ, "lim": max(1, min(limit, 100)), "off": max(0, offset)}
        if type == "income":
            where += " and amount > 0"
        elif type == "expense":
            where += " and amount < 0"
        if date_from:
            where += " and (created_at at time zone :tz)::date >= :df"
            args["df"] = date_from
        if date_to:
            where += " and (created_at at time zone :tz)::date <= :dt"
            args["dt"] = date_to
        rows = conn.execute(text(TX_COLUMNS + where + " order by created_at desc limit 1000"), args).all()
    # Name search in Python: ILIKE does not fold Cyrillic case in a C-locale database.
    needle = (q or "").strip().casefold()
    if needle:
        rows = [r for r in rows if r.merchant_name and needle in r.merchant_name.casefold()]
    page = rows[args["off"]:args["off"] + args["lim"]]
    return {"transactions": [tx_view(r) for r in page], "has_more": len(rows) > args["off"] + args["lim"]}


@wallet_router.get("/transactions/{transaction_id}")
def transaction_detail(transaction_id: UUID, request: Request):
    with engine.connect() as conn:
        user_id = member(conn, request)
        r = conn.execute(text(TX_COLUMNS + "where id = :i and user_id = :u"), {"i": str(transaction_id), "u": user_id}).first()
    if r is None:
        raise HTTPException(404, "transaction_not_found")  # also the answer for someone else's transaction
    return tx_view(r)


@wallet_router.get("/finance")
def finance(request: Request):
    """Spending and income, all computed from the customer's own ledger."""
    with engine.connect() as conn:
        user_id = member(conn, request)
        a = {"u": user_id, "tz": TZ}
        day = "(created_at at time zone :tz)"
        now = "(now() at time zone :tz)"
        totals = conn.execute(text(
            f"select coalesce(sum(-amount) filter (where amount < 0 and {day}::date = {now}::date), 0) as today, "
            f"coalesce(sum(-amount) filter (where amount < 0 and date_trunc('week', {day}) = date_trunc('week', {now})), 0) as week, "
            f"coalesce(sum(-amount) filter (where amount < 0 and date_trunc('month', {day}) = date_trunc('month', {now})), 0) as month, "
            "coalesce(sum(amount) filter (where amount > 0), 0) as income_total, "
            "coalesce(sum(-amount) filter (where amount < 0), 0) as expense_total, "
            f"coalesce(sum(amount) filter (where amount > 0 and date_trunc('month', {day}) = date_trunc('month', {now})), 0) as income_month "
            "from b1pay.transactions where user_id = :u and status = 'completed'"), a).one()
        series = conn.execute(text(
            f"select d::date as day, coalesce(sum(-t.amount), 0) as spent from generate_series({now}::date - 13, {now}::date, interval '1 day') d "
            f"left join b1pay.transactions t on t.user_id = :u and t.status = 'completed' and t.amount < 0 and {day.replace('created_at', 't.created_at')}::date = d::date "
            "group by d order by d"), a).all()
        cats = conn.execute(text(
            "select coalesce(merchant_category, 'other') as category, sum(-amount) as spent, count(*) as n from b1pay.transactions "
            f"where user_id = :u and status = 'completed' and amount < 0 and date_trunc('month', {day}) = date_trunc('month', {now}) "
            "group by 1"), a).all()
    groups: dict[str, dict] = {g: {"group": g, "spent": 0, "count": 0} for g in ("food", "retail", "coffee", "service", "other")}
    for c in cats:
        g = groups[FINANCE_GROUP.get(c.category, "other")]
        g["spent"] += c.spent
        g["count"] += c.n
    return {"spent_today": totals.today, "spent_week": totals.week, "spent_month": totals.month,
            "income_month": totals.income_month, "income_total": totals.income_total, "expense_total": totals.expense_total,
            "daily": [{"day": r.day.isoformat(), "spent": r.spent} for r in series],
            "categories": sorted((g for g in groups.values() if g["spent"]), key=lambda g: -g["spent"])}


@wallet_router.get("/security")
def security(request: Request):
    with engine.begin() as conn:
        user_id = member(conn, request)
        ensure_wallet(conn, user_id)
        return security_view(conn, user_id)


@wallet_router.post("/topup")
def top_up(body: TopUpBody, request: Request):
    """Demo top-up of fictional money; there is no card or bank behind it."""
    with engine.begin() as conn:
        user_id = member(conn, request)
        rate_limit("topup:" + user_id, 10)
        ensure_wallet(conn, user_id)
        w = conn.execute(text("update b1pay.wallets set balance = balance + :a, updated_at = now() where user_id = :u "
                              "returning id, balance"), {"a": body.amount, "u": user_id}).one()
        conn.execute(text("insert into b1pay.transactions (user_id, wallet_id, transaction_type, amount, balance_after, "
                          "authentication_method, completed_at) values (:u, :w, 'topup', :a, :b, 'account_session', now())"),
                     {"u": user_id, "w": str(w.id), "a": body.amount, "b": w.balance})
        event(conn, user_id, "wallet_topup", "success", {"amount": body.amount})
    return {"balance": w.balance}


class PassPurchaseBody(BaseModel):
    event_id: str = Field(min_length=1, max_length=64)
    type_id: str = Field(min_length=1, max_length=64)  # the price comes from the server's ticket type, never from the browser
    sample: str  # one face frame, compared 1:1 with the signed-in customer's enrolled face
    pin: str | None = Field(default=None, max_length=8)


def pass_receipt(conn, tx, title: str, duplicate: bool) -> dict:
    return {"status": "paid", "transaction_id": str(tx.id), "amount": -tx.amount, "merchant": title, "balance_after": tx.balance_after,
            "pin_verified": tx.pin_verified, "duplicate": duplicate, "pass": pass_by_tx(conn, tx.id)}


def earlier_purchase(conn, user_id: str, key: str):
    return conn.execute(text(TX_COLUMNS.replace("select id,", "select id, idempotency_key,") +
                             "where user_id = :u and idempotency_key = :k"), {"u": user_id, "k": key}).first()


@wallet_router.post("/pass-purchase")
def pass_purchase(body: PassPurchaseBody, request: Request, idempotency_key: str = Header(min_length=8, max_length=80)):
    """Buy a B1Pass ticket or membership straight from the signed-in customer's B1Pay wallet.

    The account is already known (session cookie), so the face check is 1:1 against that customer only: no search, and a face that
    is not theirs never pays. Same PIN rule, lock, biometric pause, balance check and atomic debit as the POS. The price is read
    from the ticket type on the server. The debit, the ledger row and the pass are one transaction; the same Idempotency-Key
    never charges or issues twice, and the last ticket of a type can only go to one buyer."""
    with engine.begin() as conn:
        user_id = member(conn, request)
        rate_limit("pass-purchase:" + user_id, 20)
        ensure_wallet(conn, user_id)
        done = earlier_purchase(conn, user_id, idempotency_key)
        if done:
            return pass_receipt(conn, done, done.merchant_name, True)
        t = conn.execute(text("select t.id, t.price, t.name, e.title from b1pass.pass_types t join b1pass.events e on e.id = t.event_id "
                              "where t.id = :t and t.event_id = :e"), {"t": body.type_id, "e": body.event_id}).first()
        if t is None:
            raise HTTPException(404, "pass_type_not_found")
        amount, title = t.price, f"B1Pass · {t.title}"
        if sold_out(conn, t.id):
            return {"status": "failed", "reason": "soldout"}
        sec = conn.execute(text("select pin_hash, biometric_payment_enabled as on_, locked_until > now() as locked "
                                "from b1pay.payment_security where user_id = :u"), {"u": user_id}).one()
        if not sec.on_ or sec.locked:
            return {"status": "failed", "reason": "biometric_payment_disabled" if not sec.on_ else "pin_locked"}
        pin_used = pin_needed(conn, user_id, amount)
        if pin_used and not sec.pin_hash:
            return {"status": "failed", "reason": "pin_not_set"}
        if pin_used and not body.pin:
            return {"status": "failed", "reason": "pin_required"}
        balance_now = conn.execute(text("select balance from b1pay.wallets where user_id = :u"), {"u": user_id}).scalar_one()
        if balance_now < amount:
            return {"status": "failed", "reason": "insufficient_balance"}
    # Face 1:1 outside the transaction (model inference is slow). 409 not_enrolled / 422 bad frame pass through.
    matched, similarity = verify_user_face(user_id, body.sample)
    with engine.begin() as conn:
        event(conn, user_id, "pass_face_verify", "success" if matched else "failure", {"amount": amount})
    if not matched:
        return {"status": "failed", "reason": "face_mismatch"}
    with engine.begin() as conn:
        # Everything is read again under the wallet lock: a concurrent payment or a retry may have changed it.
        wallet_row = conn.execute(text("select id, balance from b1pay.wallets where user_id = :u for update"), {"u": user_id}).one()
        done = earlier_purchase(conn, user_id, idempotency_key)
        if done:
            return pass_receipt(conn, done, done.merchant_name, True)
        sec = conn.execute(text("select pin_hash, biometric_payment_enabled as on_, locked_until > now() as locked "
                                "from b1pay.payment_security where user_id = :u for update"), {"u": user_id}).one()
        if not sec.on_ or sec.locked:
            return {"status": "failed", "reason": "biometric_payment_disabled" if not sec.on_ else "pin_locked"}
        pin_used = False
        if pin_needed(conn, user_id, amount):
            pin_used = True
            if not sec.pin_hash:
                return {"status": "failed", "reason": "pin_not_set"}
            if not body.pin:
                return {"status": "failed", "reason": "pin_required"}
            if not check_password(sec.pin_hash, body.pin):
                wrong = conn.execute(text("update b1pay.payment_security set failed_pin_attempts = failed_pin_attempts + 1, "
                                          "updated_at = now() where user_id = :u returning failed_pin_attempts"),
                                     {"u": user_id}).scalar_one()
                event(conn, user_id, "pass_pin", "failure", {})
                if wrong >= settings.max_pin_attempts:
                    conn.execute(text("update b1pay.payment_security set failed_pin_attempts = 0, "
                                      "locked_until = now() + make_interval(secs => :l) where user_id = :u"),
                                 {"u": user_id, "l": settings.pin_lock_seconds})
                    event(conn, user_id, "pay_locked", "failure", {"seconds": settings.pin_lock_seconds})
                    return {"status": "failed", "reason": "too_many_pin_attempts", "locked_seconds": settings.pin_lock_seconds}
                return {"status": "failed", "reason": "pin_incorrect", "attempts_left": settings.max_pin_attempts - wrong}
        if wallet_row.balance < amount:
            return {"status": "failed", "reason": "insufficient_balance"}
        if sold_out(conn, t.id, lock=True):  # the type row is locked now: the last ticket goes to one buyer
            return {"status": "failed", "reason": "soldout"}
        after = conn.execute(text("update b1pay.wallets set balance = balance - :a, updated_at = now() where user_id = :u "
                                  "returning balance"), {"a": amount, "u": user_id}).scalar_one()
        conn.execute(text("update b1pay.payment_security set failed_pin_attempts = 0, locked_until = null where user_id = :u"),
                     {"u": user_id})
        tx_id = conn.execute(text(
            "insert into b1pay.transactions (user_id, wallet_id, transaction_type, amount, balance_after, terminal_id, "
            "idempotency_key, merchant_name, merchant_category, authentication_method, palm_verified, face_verified, "
            "pin_verified, status, completed_at) "
            "values (:u, :w, 'payment', :a, :b, 'b1pass-web', :k, :mn, 'service', :am, false, true, :pin, 'completed', now()) "
            "returning id"),
            {"u": user_id, "w": str(wallet_row.id), "a": -amount, "b": after, "k": idempotency_key, "mn": title,
             "am": "face_pin" if pin_used else "face", "pin": pin_used}).scalar_one()
        issue_pass(conn, user_id, t.id, str(tx_id), f"BP-{str(tx_id)[:8].upper()}")
        event(conn, user_id, "pass_purchase", "success", {"amount": amount, "type": t.id})
        return {"status": "paid", "transaction_id": str(tx_id), "amount": amount, "merchant": title, "balance_after": after,
                "pin_verified": pin_used, "duplicate": False, "pass": pass_by_tx(conn, tx_id)}


class PinBody(BaseModel):
    pin: str = Field(pattern=r"^\d{4}$")
    password: str = Field(min_length=1, max_length=128)


def reauthenticate(conn, user_id: str, password: str, action: str) -> None:
    """Security settings need the account password again, so a stolen session cannot change them."""
    password_hash = conn.execute(text("select password_hash from core.users where id = :u"), {"u": user_id}).scalar_one()
    if not check_password(password_hash, password):
        event(conn, user_id, action, "failure")
        raise HTTPException(401, "bad_credentials")


@wallet_router.post("/pin")
def set_pin(body: PinBody, request: Request):
    """Set or change the 4-digit payment PIN. Needs the account password."""
    with engine.begin() as conn:
        user_id = member(conn, request)
        rate_limit("pin:" + user_id, 5)
        reauthenticate(conn, user_id, body.password, "wallet_pin_set")
        if easy_pin(body.pin):
            raise HTTPException(422, "pin_too_easy")
        ensure_wallet(conn, user_id)
        conn.execute(text("update b1pay.payment_security set pin_hash = :h, failed_pin_attempts = 0, locked_until = null, "
                          "updated_at = now() where user_id = :u"), {"h": hash_password(body.pin), "u": user_id})
        event(conn, user_id, "wallet_pin_set", "success")
    return {"pin_set": True}


class BiometricSwitchBody(BaseModel):
    enabled: bool
    password: str = Field(min_length=1, max_length=128)


@wallet_router.post("/biometric-payment")
def biometric_switch(body: BiometricSwitchBody, request: Request):
    """Pause or resume payments by palm and face. Pausing takes effect on the next scan, even mid-checkout."""
    with engine.begin() as conn:
        user_id = member(conn, request)
        rate_limit("bio-switch:" + user_id, 10)
        reauthenticate(conn, user_id, body.password, "wallet_biometric_switch")
        ensure_wallet(conn, user_id)
        conn.execute(text("update b1pay.payment_security set biometric_payment_enabled = :e, updated_at = now() where user_id = :u"),
                     {"e": body.enabled, "u": user_id})
        event(conn, user_id, "wallet_biometric_switch", "success", {"enabled": body.enabled})
        return security_view(conn, user_id)
