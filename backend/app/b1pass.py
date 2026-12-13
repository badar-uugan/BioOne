"""B1Pass: tickets and memberships entered with palm or face.

Events, ticket types, passes and gate entries live in the `b1pass` schema (migration 0011). Money is the customer's real B1Pay
(demo) wallet: the purchase itself is `POST /api/wallet/pass-purchase` in pay.py, which calls `issue_pass` here inside the same
database transaction as the debit. The gate searches only the holders of a pass for the event, then checks the pass and spends a
one-time ticket in one transaction, so two gates can never admit the same ticket.

Organizer data is limited to signed-in accounts and masks holder names; emails and user ids never leave the server.
"""
import secrets
import time
from typing import Literal

from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel, Field
from sqlalchemy import text

from .api import client_ip, event as log_event, mask_name, palm_search, session_user_id
from .config import settings
from .db import engine
from .face import face_search
from .security import rate_limit

router = APIRouter(prefix="/api/b1pass")
Gate = Literal["general", "vip", "membership"]
MAX_CANDIDATES = 500


def ms(column: str, alias: str) -> str:
    return f"(extract(epoch from {column}) * 1000)::bigint as {alias}"


PASS_COLUMNS = (
    "select p.id as pid, p.code, p.user_id, p.event_id, p.type_id, p.org_id, p.paid, p.ref, p.seat, p.cancelled, u.full_name, u.email, "
    + ms("p.bought_at", "bought") + ", " + ms("p.valid_from", "vfrom") + ", " + ms("p.valid_until", "vuntil") + ", "
    + ms("p.used_at", "used") + " from b1pass.passes p join core.users u on u.id = p.user_id "
)


def pass_view(r, own: bool) -> dict:
    """A pass as the browser sees it. The owner gets their full name and email; anyone else (organizer, gate) a masked name only."""
    return {"id": r.code, "holder": r.full_name if own else mask_name(r.full_name), "email": r.email if own else "",
            "eventId": r.event_id, "typeId": r.type_id, "orgId": r.org_id, "paid": r.paid, "ref": r.ref, "boughtAt": r.bought,
            "validFrom": r.vfrom, "validUntil": r.vuntil, "seat": r.seat, "cancelled": r.cancelled, "usedAt": r.used}


def entry_view(r) -> dict:
    return {"id": str(r.id), "at": r.at, "eventId": r.event_id, "orgId": r.org_id, "passId": r.code, "gate": r.gate,
            "decision": r.decision, "reason": r.reason, "latency": r.latency_ms, "method": r.method,
            "holder": mask_name(r.full_name) if r.full_name else None}


ENTRY_SELECT = ("select e.id, " + ms("e.at", "at") + ", e.event_id, e.org_id, p.code, e.gate, e.decision, e.reason, e.method, e.latency_ms, u.full_name "
                "from b1pass.entries e left join b1pass.passes p on p.id = e.pass_id left join core.users u on u.id = e.user_id ")


def catalogue(conn) -> dict:
    orgs = conn.execute(text("select id, name, manager, category, image from b1pass.organizations order by sort_order")).all()
    events = conn.execute(text("select id, org_id, title, category, kind, image, " + ms("starts_at", "starts") + ", " + ms("ends_at", "ends") +
                               ", venue, blurb from b1pass.events order by sort_order")).all()
    types = conn.execute(text("select t.id, t.event_id, t.name, t.level, t.price, t.quantity, t.days, "
                              "(select count(*) from b1pass.passes p where p.type_id = t.id and not p.cancelled) as sold "
                              "from b1pass.pass_types t order by t.sort_order")).all()
    return {
        "organizations": [{"id": o.id, "name": o.name, "manager": o.manager, "category": o.category, "image": o.image} for o in orgs],
        "events": [{"id": e.id, "orgId": e.org_id, "title": e.title, "category": e.category, "kind": e.kind, "image": e.image,
                    "startsAt": e.starts, "endsAt": e.ends, "venue": e.venue, "blurb": e.blurb,
                    "types": [{"id": t.id, "name": t.name, "level": t.level, "price": t.price, "quantity": t.quantity, "sold": t.sold,
                               **({"days": t.days} if t.days else {})} for t in types if t.event_id == e.id]} for e in events],
    }


@router.get("/events")
def events():
    """The catalogue: public, nothing personal in it."""
    with engine.connect() as conn:
        return catalogue(conn)


@router.get("/me/passes")
def my_passes(request: Request):
    user_id = session_user_id(request)
    with engine.connect() as conn:
        rows = conn.execute(text(PASS_COLUMNS + "where p.user_id = :u order by p.bought_at desc"), {"u": user_id}).all()
        entries = conn.execute(text(ENTRY_SELECT + "where e.user_id = :u order by e.at desc limit 100"), {"u": user_id}).all()
    return {"passes": [pass_view(r, True) for r in rows], "entries": [entry_view(r) for r in entries]}


@router.get("/organizer/{org_id}")
def organizer(org_id: str, request: Request):
    """Every pass and gate entry of one venue: what the organizer dashboard counts. Signed-in accounts only; names are masked."""
    session_user_id(request)
    with engine.connect() as conn:
        if not conn.execute(text("select 1 from b1pass.organizations where id = :o"), {"o": org_id}).first():
            raise HTTPException(404, "organization_not_found")
        passes = conn.execute(text(PASS_COLUMNS + "where p.org_id = :o order by p.bought_at desc limit 2000"), {"o": org_id}).all()
        entries = conn.execute(text(ENTRY_SELECT + "where e.org_id = :o order by e.at desc limit 300"), {"o": org_id}).all()
    return {"passes": [pass_view(r, False) for r in passes], "entries": [entry_view(r) for r in entries]}


# ---- issuing (called by the purchase, inside its transaction) ----

def seat_for(level: str, n: int) -> str:
    if level == "membership":
        return "–"
    if level == "vip":
        return f"VIP {chr(65 + n % 4)}{10 + n % 40}"
    return f"{chr(65 + n % 6)}{12 + n % 30}"


def sold_out(conn, type_id: str, lock: bool = False) -> bool:
    """True when every ticket of this type is taken. With `lock` the type row is locked first, so two buyers cannot take the last one."""
    t = conn.execute(text("select quantity from b1pass.pass_types where id = :t" + (" for update" if lock else "")), {"t": type_id}).one()
    sold = conn.execute(text("select count(*) from b1pass.passes where type_id = :t and not cancelled"), {"t": type_id}).scalar_one()
    return sold >= t.quantity


def issue_pass(conn, user_id: str, type_id: str, tx_id: str, ref: str) -> str:
    """Insert the pass for a paid purchase and return its code. The caller has already locked the type and checked it is not sold out."""
    t = conn.execute(text("select t.id, t.event_id, t.level, t.price, t.days, e.org_id, e.kind, "
                          "e.starts_at, e.ends_at from b1pass.pass_types t join b1pass.events e on e.id = t.event_id where t.id = :t"),
                     {"t": type_id}).one()
    n = conn.execute(text("select count(*) from b1pass.passes where event_id = :e"), {"e": t.event_id}).scalar_one()
    code = f"P-{t.event_id[3:6].upper()}-{secrets.token_hex(3).upper()}"
    membership = t.kind == "membership"
    conn.execute(text(
        "insert into b1pass.passes (code, user_id, event_id, type_id, org_id, paid, ref, tx_id, valid_from, valid_until, seat) values "
        "(:c, :u, :e, :t, :o, :p, :r, :x, "
        + ("now(), now() + make_interval(days => :d)" if membership else "(select starts_at - interval '6 hours' from b1pass.events where id = :e), "
           "(select ends_at from b1pass.events where id = :e)") + ", :s)"),
        {"c": code, "u": user_id, "e": t.event_id, "t": t.id, "o": t.org_id, "p": t.price, "r": ref, "x": tx_id,
         "s": seat_for(t.level, n), **({"d": t.days or 30} if membership else {})})
    return code


def pass_by_tx(conn, tx_id) -> dict | None:
    r = conn.execute(text(PASS_COLUMNS + "where p.tx_id = :x"), {"x": str(tx_id)}).first()
    return pass_view(r, True) if r else None


# ---- the gate ----

class GateBody(BaseModel):
    event_id: str = Field(min_length=1, max_length=64)
    gate: Gate


class GateIdentifyBody(GateBody):
    modality: Literal["palm", "face"]
    samples: list[str] = Field(min_length=1, max_length=3)


class GateManualBody(GateBody):
    pass_id: str = Field(min_length=1, max_length=40)  # the pass code the operator picked after checking the visitor's ID


def terminal_guard(request: Request) -> None:
    if settings.terminal_key and request.headers.get("x-terminal-key") != settings.terminal_key:
        raise HTTPException(401, "terminal_key_required")


def admit(conn, event_id: str, gate: str, user_id: str | None, method: str, latency_ms: int, pass_code: str | None = None) -> dict:
    """The one check-and-record. Reads the visitor's passes for the event under a row lock; a granted one-time ticket is marked used
    in the same transaction, so two gates cannot both admit it. Every decision is logged, granted or denied."""
    ev = conn.execute(text("select id, org_id, kind from b1pass.events where id = :e"), {"e": event_id}).first()
    if ev is None:
        raise HTTPException(404, "event_not_found")
    now = conn.execute(text("select (extract(epoch from now()) * 1000)::bigint")).scalar_one()
    chosen = None
    reason = "unknown"
    decision = "denied"
    if user_id is not None:
        rows = conn.execute(text(PASS_COLUMNS.replace("select p.id as pid", "select t.level, p.id as pid").replace(
            "from b1pass.passes p", "from b1pass.passes p join b1pass.pass_types t on t.id = p.type_id") +
            "where p.event_id = :e and p.user_id = :u" + (" and p.code = :c" if pass_code else "") + " for update of p"),
            {"e": event_id, "u": user_id, **({"c": pass_code} if pass_code else {})}).all()
        def status(r) -> str:
            if r.cancelled:
                return "cancelled"
            if r.used:
                return "used"
            if now > r.vuntil:
                return "expired"
            if now < r.vfrom:
                return "upcoming"
            return "active"
        order = {"active": 0, "used": 1, "upcoming": 2, "expired": 3, "cancelled": 4}
        rows = sorted(rows, key=lambda r: order[status(r)])
        if not rows:
            reason = "no_pass"
        else:
            chosen = rows[0]
            state = status(chosen)
            fits = (chosen.level == "membership") if gate == "membership" else (chosen.level == "vip") if gate == "vip" else chosen.level in ("general", "vip")
            if state != "active":
                reason = state
            elif not fits:
                reason = "wrong_gate"
            else:
                decision, reason = "granted", None
                if ev.kind == "event":
                    conn.execute(text("update b1pass.passes set used_at = now() where id = :p"), {"p": str(chosen.pid)})
    entry_id = conn.execute(text(
        "insert into b1pass.entries (event_id, org_id, pass_id, user_id, gate, decision, reason, method, latency_ms) "
        "values (:e, :o, :p, :u, :g, :d, :r, :m, :l) returning id"),
        {"e": event_id, "o": ev.org_id, "p": str(chosen.pid) if chosen is not None else None, "u": user_id, "g": gate, "d": decision,
         "r": reason, "m": method, "l": latency_ms}).scalar_one()
    entry = conn.execute(text(ENTRY_SELECT + "where e.id = :i"), {"i": str(entry_id)}).one()
    pass_row = conn.execute(text(PASS_COLUMNS + "where p.id = :p"), {"p": str(chosen.pid)}).first() if chosen is not None else None
    return {"decision": decision, "reason": reason, "pass": pass_view(pass_row, False) if pass_row is not None else None, "entry": entry_view(entry)}


@router.post("/gate/identify")
def gate_identify(body: GateIdentifyBody, request: Request):
    """Palm or face 1:N over the holders of a pass for this event only, then the pass check. The server builds the candidate list;
    the browser cannot widen the search."""
    terminal_guard(request)
    rate_limit("pass-gate:" + client_ip(request), 30)
    started = time.perf_counter()
    with engine.connect() as conn:
        if not conn.execute(text("select 1 from b1pass.events where id = :e"), {"e": body.event_id}).first():
            raise HTTPException(404, "event_not_found")
        holders = [str(r.user_id) for r in conn.execute(text(
            "select distinct user_id from b1pass.passes where event_id = :e and not cancelled limit :n"),
            {"e": body.event_id, "n": MAX_CANDIDATES}).all()]
    user_id, gallery = None, 0
    if holders:
        found = (palm_search if body.modality == "palm" else face_search)(body.samples, "b1pay", holders)
        gallery = found["gallery_size"]
        if found["matched"]:
            user_id = str(found["best"][1].user_id)
    with engine.begin() as conn:
        verdict = admit(conn, body.event_id, body.gate, user_id, body.modality, int((time.perf_counter() - started) * 1000))
        if user_id:
            log_event(conn, user_id, "pass_gate", verdict["decision"] == "granted" and "success" or "failure", {"event": body.event_id})
    return {**verdict, "gallery_size": gallery, "holders": len(holders)}


@router.post("/gate/manual")
def gate_manual(body: GateManualBody, request: Request):
    """Manual verification: the operator checked the visitor's ID and picked the pass. Signed-in accounts only, logged as `manual`."""
    session_user_id(request)
    rate_limit("pass-gate-manual:" + client_ip(request), 30)
    with engine.begin() as conn:
        holder = conn.execute(text("select user_id from b1pass.passes where code = :c and event_id = :e"),
                              {"c": body.pass_id, "e": body.event_id}).first()
        return admit(conn, body.event_id, body.gate, str(holder.user_id) if holder else None, "manual", 0, body.pass_id if holder else None)


@router.get("/gate/{event_id}/holders")
def gate_holders(event_id: str, request: Request):
    """Pass holders of one event with masked names, for the operator's manual-verification list."""
    session_user_id(request)
    with engine.connect() as conn:
        rows = conn.execute(text(PASS_COLUMNS + "where p.event_id = :e and not p.cancelled order by p.bought_at desc limit 50"), {"e": event_id}).all()
    return {"passes": [pass_view(r, False) for r in rows]}
