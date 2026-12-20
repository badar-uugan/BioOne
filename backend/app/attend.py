"""B1Attend classroom attendance on the server: rosters, class sessions, check-in by palm or face 1:N.

- A teacher adds students who registered for B1Attend by student ID; only they are in that class's gallery.
- Check-in: the camera sends palm/face crops for an open class session. The server searches ONLY that class roster,
  decides present/late and stores the record. The browser never says who checked in.
- A signed-in student reads their own classes and attendance (GET /me).

Courses and teachers are the fictional demo list in frontend/src/features/b1attend/data/mock.ts (COURSE_IDS below).
DEMO: the teacher dashboard has no staff login yet, so the teacher endpoints are open and rate-limited per client.
"""
import re
from datetime import date as Day, datetime, timedelta, timezone
from uuid import UUID

from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel, Field
from sqlalchemy import text

from bioone_ai.face import infer as face_infer
from bioone_ai.palm import infer as palm_infer

from .api import client_ip, event, palm_search, session_user_id
from .db import engine
from .face import face_search
from .security import rate_limit

router = APIRouter(prefix="/api/b1attend")

# Same ids as the demo course list in the frontend (features/b1attend/data/mock.ts), each tied to ONE university.
# A class only takes students, requests and teachers of its own university: schools never mix.
COURSES = {
    **{c: "num" for c in ("CS-101", "CS-205", "AI-310", "MATH-110", "MATH-201", "SE-220", "SE-240", "SE-330")},
    **{c: "must" for c in ("ICSI253", "ICSI262", "MATH202", "ICSI204")},
    **{c: "muls" for c in ("IT-120", "IT-230", "STAT-101", "MATH-150")},
}
COURSE_IDS = set(COURSES)
KINDS = ("lecture", "lab", "seminar")
LATE_AFTER_MINUTES = 10  # check-ins after this count as late (same rule as the frontend shows)
# A check-in the teacher forgot to close ends by itself this long after it opened (a class is 90 minutes), so a
# session left open on another day never collects today's check-ins.
SESSION_MAX_HOURS = 4


def closed_sql(alias: str = "") -> str:
    """closed_at as it should be read: the real one, or opened_at + SESSION_MAX_HOURS once that has passed."""
    a = alias + "." if alias else ""
    return (f"coalesce({a}closed_at, case when {a}opened_at < now() - make_interval(hours => {SESSION_MAX_HOURS}) "
            f"then {a}opened_at + make_interval(hours => {SESSION_MAX_HOURS}) end)")
STATUSES = ("present", "late", "absent", "excused")


def ms(value: datetime | None) -> int | None:
    return int(value.timestamp() * 1000) if value else None


def course_or_404(course_id: str) -> str:
    if course_id not in COURSE_IDS:
        raise HTTPException(404, "course_not_found")
    return course_id


STUDENT_SQL = (
    "select p.user_id, u.full_name, p.university, p.student_id, p.program, "
    "exists (select 1 from core.biometric_templates t where t.user_id = p.user_id and t.modality = 'palm' "
    "  and t.state = 'active' and t.model_name = :pm) as palm, "
    "exists (select 1 from core.biometric_templates t where t.user_id = p.user_id and t.modality = 'face' "
    "  and t.state = 'active' and t.model_name = :fm) as face "
    "from b1attend.profiles p "
    "join core.users u on u.id = p.user_id and u.status <> 'suspended' "
    "join core.user_services s on s.user_id = p.user_id and s.service_id = 'b1attend' and s.status = 'active' ")
MODELS = {"pm": palm_infer.MODEL_NAME, "fm": face_infer.MODEL_NAME}


def student_view(row) -> dict:
    return {"user_id": str(row.user_id), "full_name": row.full_name, "university": row.university,
            "student_id": row.student_id, "program": row.program,
            "enrolled": [m for m, ok in (("palm", row.palm), ("face", row.face)) if ok]}


def find_registered(conn, student_id: str, university: str | None):
    key = re.sub(r"[\s-]", "", student_id).upper()
    if not re.fullmatch(r"[A-Z0-9]{4,16}", key):
        raise HTTPException(422, "invalid_student_id")
    return conn.execute(text(STUDENT_SQL + "where p.student_id = :k and (cast(:un as text) is null or p.university = :un) "
                             "order by p.created_at limit 1"), {"k": key, "un": university, **MODELS}).first()


@router.get("/students/{student_id}")
def find_student(student_id: str, request: Request, university: str | None = None):
    session_user_id(request)  # teacher routes: signed-in accounts only (real staff roles come later)
    rate_limit("attend-lookup:" + client_ip(request), 60)
    with engine.connect() as conn:
        row = find_registered(conn, student_id, university)
    if row is None:
        raise HTTPException(404, "student_not_found")
    return student_view(row)


@router.get("/courses/{course_id}/candidates")
def candidates(course_id: str, request: Request, q: str = ""):
    """Teacher: B1Attend students of this class's own university who are NOT on the roster yet, so one tap adds them
    (no need to type a student ID). Demo: the teacher endpoints have no staff login yet."""
    session_user_id(request)  # teacher routes: signed-in accounts only (real staff roles come later)
    rate_limit("attend-read:" + client_ip(request), 240)
    course_or_404(course_id)
    with engine.connect() as conn:
        rows = conn.execute(text(
            STUDENT_SQL + "where p.university = :un and not exists (select 1 from b1attend.roster r where r.course_id = :c and r.user_id = p.user_id) "
            "and (:q = '' or lower(u.full_name) like :like or p.student_id like :qid) order by p.created_at desc limit 30"),
            {"un": COURSES[course_id], "c": course_id, "q": q.strip(), "like": f"%{q.strip().lower()}%", "qid": f"%{re.sub(r'[ -]', '', q).upper()}%", **MODELS}).all()
        return {"students": [student_view(r) for r in rows]}


def course_state(conn, course_id: str) -> dict:
    roster = conn.execute(text(
        STUDENT_SQL.replace("from b1attend.profiles p ", "from b1attend.roster r join b1attend.profiles p on p.user_id = r.user_id ")
        .replace("select p.user_id,", "select r.added_at, p.user_id,")
        + "where r.course_id = :c order by u.full_name"), {"c": course_id, **MODELS}).all()
    sessions = conn.execute(text(f"select id, opened_at, {closed_sql()} as closed_at, kind from b1attend.class_sessions where course_id = :c "
                                 "order by opened_at desc limit 60"), {"c": course_id}).all()
    records = conn.execute(text(
        "select a.session_id, a.user_id, a.status, a.method, a.score, a.edited, a.at from b1attend.attendance a "
        "join b1attend.class_sessions s on s.id = a.session_id where s.course_id = :c"), {"c": course_id}).all()
    by_session: dict[str, dict] = {}
    for r in records:
        by_session.setdefault(str(r.session_id), {})[str(r.user_id)] = {
            "status": r.status, "method": r.method, "score": r.score, "edited": r.edited, "at": ms(r.at)}
    return {
        "course_id": course_id,
        "roster": [{**student_view(r), "added_at": ms(r.added_at)} for r in roster],
        "university": COURSES[course_id],
        "sessions": [{"id": str(s.id), "opened_at": ms(s.opened_at), "closed_at": ms(s.closed_at), "kind": s.kind,
                      "records": by_session.get(str(s.id), {})} for s in sessions],
    }


@router.get("/courses/{course_id}")
def get_course(course_id: str, request: Request):
    """Teacher view of one class: roster and session history with every record."""
    session_user_id(request)  # teacher routes: signed-in accounts only (real staff roles come later)
    rate_limit("attend-read:" + client_ip(request), 240)
    with engine.connect() as conn:
        return course_state(conn, course_or_404(course_id))


class AddBody(BaseModel):
    university: str = Field(max_length=10)
    student_id: str = Field(max_length=32)


@router.post("/courses/{course_id}/roster")
def add_student(course_id: str, body: AddBody, request: Request):
    """Adds a registered B1Attend student (looked up by university + student ID) to the class."""
    session_user_id(request)  # teacher routes: signed-in accounts only (real staff roles come later)
    rate_limit("attend-write:" + client_ip(request), 120)
    course_or_404(course_id)
    if body.university != COURSES[course_id]:
        raise HTTPException(422, "wrong_university")  # a class takes students of its own university only
    with engine.begin() as conn:
        row = find_registered(conn, body.student_id, body.university)
        if row is None:
            raise HTTPException(404, "student_not_found")
        added = conn.execute(text("insert into b1attend.roster (course_id, user_id) values (:c, :u) "
                                  "on conflict do nothing returning user_id"), {"c": course_id, "u": str(row.user_id)}).first()
        return {"added": added is not None, "student": student_view(row), "course": course_state(conn, course_id)}


@router.delete("/courses/{course_id}/roster/{user_id}")
def remove_student(course_id: str, user_id: UUID, request: Request):
    """Takes a student off the class. Past attendance records stay for the record."""
    session_user_id(request)  # teacher routes: signed-in accounts only (real staff roles come later)
    rate_limit("attend-write:" + client_ip(request), 120)
    course_or_404(course_id)
    with engine.begin() as conn:
        conn.execute(text("delete from b1attend.roster where course_id = :c and user_id = :u"), {"c": course_id, "u": str(user_id)})
        return course_state(conn, course_id)


class OpenBody(BaseModel):
    kind: str = "lecture"
    date: Day | None = None  # any class date: records a closed session there for the teacher to fill in


@router.post("/courses/{course_id}/sessions")
def open_session(course_id: str, request: Request, body: OpenBody | None = None):
    """Opens check-in for the class (lecture, lab or seminar), or returns the one already open."""
    session_user_id(request)  # teacher routes: signed-in accounts only (real staff roles come later)
    rate_limit("attend-write:" + client_ip(request), 120)
    course_or_404(course_id)
    kind = body.kind if body else "lecture"
    if kind not in KINDS:
        raise HTTPException(422, "invalid_kind")
    if body and body.date:
        return add_dated_session(course_id, kind, body.date)
    with engine.begin() as conn:
        # A forgotten open session would block the new one (one open session per class): end it first.
        conn.execute(text(f"update b1attend.class_sessions set closed_at = {closed_sql()} where course_id = :c "
                          f"and closed_at is null and {closed_sql()} is not null"), {"c": course_id})
        conn.execute(text("insert into b1attend.class_sessions (course_id, kind) values (:c, :k) "
                          "on conflict (course_id) where closed_at is null do nothing"), {"c": course_id, "k": kind})
        return course_state(conn, course_id)


def add_dated_session(course_id: str, kind: str, day: Day) -> dict:
    """A class on ANY calendar date (past, today or future, in or out of the term): one closed session of this kind
    at 09:40 Ulaanbaatar that day, unless that calendar week already has one of this kind. The teacher then sets each
    student's status by hand. Nothing here depends on the course timetable."""
    monday = day - timedelta(days=day.weekday())
    opened = datetime(day.year, day.month, day.day, 1, 40, tzinfo=timezone.utc)  # 09:40 UTC+8
    week_start = datetime(monday.year, monday.month, monday.day, tzinfo=timezone(timedelta(hours=8)))  # Monday 00:00 UTC+8
    with engine.begin() as conn:
        exists = conn.execute(text(
            "select 1 from b1attend.class_sessions where course_id = :c and kind = :k and opened_at >= :a and opened_at < :b"),
            {"c": course_id, "k": kind, "a": week_start, "b": week_start + timedelta(days=7)}).first()
        if not exists:
            conn.execute(text("insert into b1attend.class_sessions (course_id, kind, opened_at, closed_at) values (:c, :k, :o, :x)"),
                         {"c": course_id, "k": kind, "o": opened, "x": opened + timedelta(minutes=90)})
        return course_state(conn, course_id)


def load_session(conn, session_id: UUID, lock: bool = False):
    row = conn.execute(text(f"select id, course_id, opened_at, {closed_sql()} as closed_at, (now() - opened_at) > make_interval(mins => :late) as late "
                            "from b1attend.class_sessions where id = :i" + (" for update" if lock else "")),
                       {"i": str(session_id), "late": LATE_AFTER_MINUTES}).first()
    if row is None:
        raise HTTPException(404, "session_not_found")
    return row


@router.post("/sessions/{session_id}/close")
def close_session(session_id: UUID, request: Request):
    session_user_id(request)  # teacher routes: signed-in accounts only (real staff roles come later)
    rate_limit("attend-write:" + client_ip(request), 120)
    with engine.begin() as conn:
        row = load_session(conn, session_id, lock=True)
        conn.execute(text(f"update b1attend.class_sessions set closed_at = coalesce({closed_sql()}, now()) where id = :i and closed_at is null"),
                     {"i": str(session_id)})
        return course_state(conn, row.course_id)


class RecordBody(BaseModel):
    status: str | None  # None clears the record (back to waiting)


@router.put("/sessions/{session_id}/records/{user_id}")
def set_record(session_id: UUID, user_id: UUID, body: RecordBody, request: Request):
    """Teacher correction by hand. Marked as edited."""
    session_user_id(request)  # teacher routes: signed-in accounts only (real staff roles come later)
    rate_limit("attend-write:" + client_ip(request), 240)
    if body.status is not None and body.status not in STATUSES:
        raise HTTPException(422, "invalid_status")
    with engine.begin() as conn:
        row = load_session(conn, session_id)
        if body.status is None:
            conn.execute(text("delete from b1attend.attendance where session_id = :s and user_id = :u"),
                         {"s": str(session_id), "u": str(user_id)})
        else:
            conn.execute(text(
                "insert into b1attend.attendance (session_id, user_id, status, method, edited) values (:s, :u, :st, 'manual', true) "
                "on conflict (session_id, user_id) do update set status = excluded.status, edited = true"),
                {"s": str(session_id), "u": str(user_id), "st": body.status})
        return course_state(conn, row.course_id)


class IdentifyBody(BaseModel):
    modality: str = Field(pattern="^(palm|face)$")
    samples: list[str] = Field(min_length=1, max_length=3)


@router.post("/sessions/{session_id}/identify")
def identify_and_check_in(session_id: UUID, body: IdentifyBody, request: Request):
    """Palm or face 1:N over THIS class roster only, then records present/late. One check-in per student."""
    rate_limit("attend-identify:" + client_ip(request), 60)
    with engine.connect() as conn:
        row = load_session(conn, session_id)
        if row.closed_at:
            raise HTTPException(409, "session_closed")
        candidates = [r.user_id for r in conn.execute(text("select user_id from b1attend.roster where course_id = :c"),
                                                      {"c": row.course_id})]
    if not candidates:
        return {"outcome": "no_match", "gallery_size": 0, "score": None}
    search = palm_search if body.modality == "palm" else face_search
    found = search(body.samples, "b1attend", candidates)  # 422 poor_quality etc. pass through
    best = found["best"]
    score = round(best[0], 4) if best else None
    if not found["matched"]:
        return {"outcome": "no_match", "gallery_size": found["gallery_size"], "score": score}
    user_id = str(best[1].user_id)
    with engine.begin() as conn:
        row = load_session(conn, session_id, lock=True)
        if row.closed_at:
            raise HTTPException(409, "session_closed")
        status = "late" if row.late else "present"
        inserted = conn.execute(text(
            "insert into b1attend.attendance (session_id, user_id, status, method, score) values (:s, :u, :st, :m, :sc) "
            "on conflict (session_id, user_id) do nothing returning status, at"),
            {"s": str(session_id), "u": user_id, "st": status, "m": body.modality, "sc": best[0]}).first()
        record = inserted or conn.execute(text("select status, at from b1attend.attendance where session_id = :s and user_id = :u"),
                                          {"s": str(session_id), "u": user_id}).one()
        student = conn.execute(text("select p.student_id, u.full_name from b1attend.profiles p join core.users u on u.id = p.user_id "
                                    "where p.user_id = :u"), {"u": user_id}).one()
        event(conn, user_id, "attend_check_in", "success", {"course": row.course_id, "modality": body.modality, "score": best[0]})
    return {"outcome": ("late" if record.status == "late" else "ok") if inserted else "already",
            "user_id": user_id, "student_id": student.student_id, "full_name": student.full_name,
            "status": record.status, "at": ms(record.at), "score": score, "gallery_size": found["gallery_size"]}


# --- Enrollment requests: a student asks to join a class, the teacher decides ------------------------------------

class RequestBody(BaseModel):
    course_id: str = Field(max_length=20)


def request_view(row) -> dict:
    return {"id": str(row.id), "course_id": row.course_id, "status": row.status,
            "created_at": ms(row.created_at), "decided_at": ms(row.decided_at)}


@router.post("/requests", status_code=201)
def request_enrollment(body: RequestBody, request: Request):
    """Signed-in student asks to join a class. One request per class: a pending/approved one blocks a duplicate;
    after a rejection the student may ask again."""
    user_id = session_user_id(request)
    rate_limit("attend-request:" + user_id, 20)
    course_id = course_or_404(body.course_id)
    with engine.begin() as conn:
        member = conn.execute(text("select p.university from b1attend.profiles p join core.user_services s on s.user_id = p.user_id "
                                   "and s.service_id = 'b1attend' and s.status = 'active' where p.user_id = :u"), {"u": user_id}).first()
        if not member:
            raise HTTPException(403, "not_a_student")
        if member.university != COURSES[course_id]:
            raise HTTPException(403, "other_university")  # only classes of the student's own university
        if conn.execute(text("select 1 from b1attend.roster where course_id = :c and user_id = :u"), {"c": course_id, "u": user_id}).first():
            raise HTTPException(409, "already_enrolled")
        row = conn.execute(text(
            "insert into b1attend.enroll_requests (course_id, user_id) values (:c, :u) "
            "on conflict (course_id, user_id) do update set status = 'pending', created_at = now(), decided_at = null "
            "where b1attend.enroll_requests.status = 'rejected' returning id, course_id, status, created_at, decided_at"),
            {"c": course_id, "u": user_id}).first()
        if row is None:
            raise HTTPException(409, "request_exists")
        return request_view(row)


@router.get("/requests/mine")
def my_requests(request: Request):
    user_id = session_user_id(request)
    with engine.connect() as conn:
        rows = conn.execute(text("select id, course_id, status, created_at, decided_at from b1attend.enroll_requests "
                                 "where user_id = :u order by created_at desc"), {"u": user_id})
        return {"requests": [request_view(r) for r in rows]}


@router.get("/courses/{course_id}/requests")
def course_requests(course_id: str, request: Request):
    """Teacher view: pending requests for the class, with the student's details."""
    session_user_id(request)  # teacher routes: signed-in accounts only (real staff roles come later)
    rate_limit("attend-read:" + client_ip(request), 240)
    course_or_404(course_id)
    with engine.connect() as conn:
        rows = conn.execute(text(
            "select q.id, q.course_id, q.status, q.created_at, q.decided_at, u.full_name, p.student_id, p.program, p.university "
            "from b1attend.enroll_requests q join core.users u on u.id = q.user_id "
            "left join b1attend.profiles p on p.user_id = q.user_id where q.course_id = :c and q.status = 'pending' "
            "order by q.created_at"), {"c": course_id})
        return {"requests": [{**request_view(r), "full_name": r.full_name, "student_id": r.student_id,
                              "program": r.program, "university": r.university} for r in rows]}


class DecideBody(BaseModel):
    approve: bool


@router.post("/requests/{request_id}/decide")
def decide_request(request_id: UUID, body: DecideBody, request: Request):
    """Approve adds the student to the class roster in the same transaction; reject only closes the request."""
    session_user_id(request)  # teacher routes: signed-in accounts only (real staff roles come later)
    rate_limit("attend-write:" + client_ip(request), 120)
    with engine.begin() as conn:
        row = conn.execute(text("select id, course_id, user_id, status from b1attend.enroll_requests where id = :i for update"),
                           {"i": str(request_id)}).first()
        if row is None:
            raise HTTPException(404, "request_not_found")
        if row.status != "pending":
            raise HTTPException(409, "already_decided")
        conn.execute(text("update b1attend.enroll_requests set status = :s, decided_at = now() where id = :i"),
                     {"s": "approved" if body.approve else "rejected", "i": str(request_id)})
        if body.approve:
            conn.execute(text("insert into b1attend.roster (course_id, user_id) values (:c, :u) on conflict do nothing"),
                         {"c": row.course_id, "u": str(row.user_id)})
        return course_state(conn, row.course_id)


@router.get("/me")
def my_attendance(request: Request):
    """Signed-in student: the classes they were added to and their own record in each session (no classmates)."""
    user_id = session_user_id(request)
    with engine.connect() as conn:
        profile = conn.execute(text("select student_id, university, program from b1attend.profiles where user_id = :u"),
                               {"u": user_id}).first()
        rows = conn.execute(text(
            f"select r.course_id, r.added_at, s.id as session_id, s.opened_at, {closed_sql('s')} as closed_at, s.kind, "
            "a.status, a.method, a.score, a.edited, a.at "
            "from b1attend.roster r "
            "left join b1attend.class_sessions s on s.course_id = r.course_id "
            "left join b1attend.attendance a on a.session_id = s.id and a.user_id = r.user_id "
            "where r.user_id = :u order by r.course_id, s.opened_at desc"), {"u": user_id}).all()
    courses: dict[str, dict] = {}
    for r in rows:
        course = courses.setdefault(r.course_id, {"course_id": r.course_id, "added_at": ms(r.added_at), "sessions": []})
        if r.session_id:
            record = {"status": r.status, "method": r.method, "score": r.score, "edited": r.edited, "at": ms(r.at)} if r.status else None
            course["sessions"].append({"id": str(r.session_id), "opened_at": ms(r.opened_at), "closed_at": ms(r.closed_at), "kind": r.kind,
                                       "records": {user_id: record} if record else {}})
    return {"user_id": user_id, "student": {"student_id": profile.student_id, "university": profile.university,
                                            "program": profile.program} if profile else None,
            "courses": list(courses.values())}
