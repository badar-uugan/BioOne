"""B1ID classroom attendance. Teachers own courses and sessions; students join with a code.

Roles come from registration (core.users.b1id_role). A Pay-only account has no role and gets 403 here.
"""
import secrets
from typing import Literal
from uuid import UUID

from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel, Field
from sqlalchemy import text

from .api import session_user_id
from .db import engine
from .security import rate_limit

router = APIRouter(prefix="/api/b1id")
LATE_AFTER_MINUTES = 10
JOIN_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"  # no 0/O/1/I


def iso(value) -> str | None:
    return value.isoformat() if value else None


def actor(conn, request: Request, role: str) -> str:
    user_id = session_user_id(request)
    found = conn.execute(text("select b1id_role from core.users where id = :u"), {"u": user_id}).scalar_one_or_none()
    if found != role:
        raise HTTPException(403, "wrong_role")
    return user_id


def own_course(conn, course_id: UUID, teacher_id: str):
    row = conn.execute(text("select id, code, title, room, schedule, join_code from b1id.courses "
                            "where id = :c and teacher_id = :t"), {"c": str(course_id), "t": teacher_id}).first()
    if not row:
        raise HTTPException(404, "course_not_found")
    return row


def own_session(conn, session_id: UUID, teacher_id: str):
    row = conn.execute(text(
        "select s.id, s.course_id, s.opened_at, s.closed_at from b1id.class_sessions s "
        "join b1id.courses c on c.id = s.course_id where s.id = :s and c.teacher_id = :t"),
        {"s": str(session_id), "t": teacher_id}).first()
    if not row:
        raise HTTPException(404, "session_not_found")
    return row


class CourseBody(BaseModel):
    code: str = Field(min_length=2, max_length=20)
    title: str = Field(min_length=2, max_length=100)
    room: str = Field(default="", max_length=40)
    schedule: str = Field(default="", max_length=60)


class JoinBody(BaseModel):
    join_code: str = Field(min_length=4, max_length=12)


class CheckinBody(BaseModel):
    user_id: UUID
    method: Literal["palm", "face"]


class StatusBody(BaseModel):
    status: Literal["present", "late", "absent", "excused"] | None


@router.get("/courses")
def list_courses(request: Request):
    with engine.connect() as conn:
        user_id = session_user_id(request)
        role = conn.execute(text("select b1id_role from core.users where id = :u"), {"u": user_id}).scalar_one_or_none()
        if role == "teacher":
            rows = conn.execute(text(
                "select c.id, c.code, c.title, c.room, c.schedule, c.join_code, "
                " (select count(*) from b1id.enrollments e where e.course_id = c.id) as students, "
                " (select s.id from b1id.class_sessions s where s.course_id = c.id and s.closed_at is null) as open_session "
                "from b1id.courses c where c.teacher_id = :u order by c.created_at"), {"u": user_id})
            return {"role": "teacher", "courses": [
                {"id": str(r.id), "code": r.code, "title": r.title, "room": r.room, "schedule": r.schedule,
                 "join_code": r.join_code, "students": r.students,
                 "open_session": str(r.open_session) if r.open_session else None} for r in rows]}
        if role == "student":
            rows = conn.execute(text(
                "select c.id, c.code, c.title, c.room, c.schedule, u.full_name as teacher, "
                " (select s.id from b1id.class_sessions s where s.course_id = c.id and s.closed_at is null) as open_session "
                "from b1id.enrollments e join b1id.courses c on c.id = e.course_id join core.users u on u.id = c.teacher_id "
                "where e.user_id = :u order by e.joined_at"), {"u": user_id})
            return {"role": "student", "courses": [
                {"id": str(r.id), "code": r.code, "title": r.title, "room": r.room, "schedule": r.schedule,
                 "teacher": r.teacher, "open_session": str(r.open_session) if r.open_session else None} for r in rows]}
    raise HTTPException(403, "wrong_role")


@router.post("/courses", status_code=201)
def create_course(body: CourseBody, request: Request):
    with engine.begin() as conn:
        teacher = actor(conn, request, "teacher")
        rate_limit("course:" + teacher, 20)
        for _ in range(10):
            join_code = "".join(secrets.choice(JOIN_ALPHABET) for _ in range(6))
            if not conn.execute(text("select 1 from b1id.courses where join_code = :j"), {"j": join_code}).first():
                break
        course_id = conn.execute(text(
            "insert into b1id.courses (teacher_id, code, title, room, schedule, join_code) "
            "values (:t, :c, :ti, :r, :s, :j) returning id"),
            {"t": teacher, "c": body.code.strip().upper(), "ti": body.title.strip(), "r": body.room.strip(),
             "s": body.schedule.strip(), "j": join_code}).scalar_one()
    return {"id": str(course_id), "join_code": join_code}


@router.delete("/courses/{course_id}")
def delete_course(course_id: UUID, request: Request):
    with engine.begin() as conn:
        teacher = actor(conn, request, "teacher")
        own_course(conn, course_id, teacher)
        conn.execute(text("delete from b1id.courses where id = :c"), {"c": str(course_id)})
    return {"ok": True}


@router.post("/courses/join")
def join_course(body: JoinBody, request: Request):
    with engine.begin() as conn:
        student = actor(conn, request, "student")
        rate_limit("join:" + student, 10)
        course = conn.execute(text("select id, code, title from b1id.courses where join_code = :j"),
                              {"j": body.join_code.strip().upper()}).first()
        if not course:
            raise HTTPException(404, "course_not_found")
        conn.execute(text("insert into b1id.enrollments (course_id, user_id) values (:c, :u) on conflict do nothing"),
                     {"c": str(course.id), "u": student})
    return {"id": str(course.id), "code": course.code, "title": course.title}


@router.delete("/courses/{course_id}/enrollment")
def leave_course(course_id: UUID, request: Request):
    with engine.begin() as conn:
        student = actor(conn, request, "student")
        conn.execute(text("delete from b1id.enrollments where course_id = :c and user_id = :u"),
                     {"c": str(course_id), "u": student})
    return {"ok": True}


@router.delete("/courses/{course_id}/students/{user_id}")
def remove_student(course_id: UUID, user_id: UUID, request: Request):
    with engine.begin() as conn:
        teacher = actor(conn, request, "teacher")
        own_course(conn, course_id, teacher)
        conn.execute(text("delete from b1id.enrollments where course_id = :c and user_id = :u"),
                     {"c": str(course_id), "u": str(user_id)})
    return {"ok": True}


def records_of(conn, session_ids: list[str], only_user: str | None = None) -> dict[str, dict]:
    out: dict[str, dict] = {sid: {} for sid in session_ids}
    if not session_ids:
        return out
    rows = conn.execute(text(
        "select session_id, user_id, status, method, at, edited from b1id.attendance "
        "where session_id = any(cast(:ids as uuid[])) and (cast(:u as uuid) is null or user_id = cast(:u as uuid))"),
        {"ids": session_ids, "u": only_user})
    for r in rows:
        out[str(r.session_id)][str(r.user_id)] = {"status": r.status, "method": r.method, "at": iso(r.at), "edited": r.edited}
    return out


@router.get("/courses/{course_id}")
def course_detail(course_id: UUID, request: Request):
    with engine.connect() as conn:
        user_id = session_user_id(request)
        role = conn.execute(text("select b1id_role from core.users where id = :u"), {"u": user_id}).scalar_one_or_none()
        if role == "teacher":
            course = own_course(conn, course_id, user_id)
            only = None
        elif role == "student":
            course = conn.execute(text(
                "select c.id, c.code, c.title, c.room, c.schedule from b1id.courses c "
                "join b1id.enrollments e on e.course_id = c.id and e.user_id = :u where c.id = :c"),
                {"u": user_id, "c": str(course_id)}).first()
            if not course:
                raise HTTPException(404, "course_not_found")
            only = user_id
        else:
            raise HTTPException(403, "wrong_role")
        sessions = conn.execute(text(
            "select id, opened_at, closed_at from b1id.class_sessions where course_id = :c order by opened_at desc limit 40"),
            {"c": str(course_id)}).all()
        records = records_of(conn, [str(s.id) for s in sessions], only)
        detail = {"id": str(course.id), "code": course.code, "title": course.title, "room": course.room,
                  "schedule": course.schedule, "late_after_minutes": LATE_AFTER_MINUTES,
                  "sessions": [{"id": str(s.id), "opened_at": iso(s.opened_at), "closed_at": iso(s.closed_at),
                                "records": records[str(s.id)]} for s in sessions]}
        if role == "teacher":
            detail["join_code"] = course.join_code
            rows = conn.execute(text(
                "select u.id, u.full_name, u.b1id_student_id, u.b1id_program, "
                " exists (select 1 from core.biometric_templates t where t.user_id = u.id and t.modality = 'palm' and t.state = 'active') as palm, "
                " exists (select 1 from core.biometric_templates t where t.user_id = u.id and t.modality = 'face' and t.state = 'active') as face "
                "from b1id.enrollments e join core.users u on u.id = e.user_id where e.course_id = :c order by u.full_name"),
                {"c": str(course_id)})
            detail["students"] = [{"user_id": str(r.id), "name": r.full_name, "student_id": r.b1id_student_id,
                                   "program": r.b1id_program, "palm": bool(r.palm), "face": bool(r.face)} for r in rows]
        return detail


@router.post("/courses/{course_id}/sessions", status_code=201)
def open_session(course_id: UUID, request: Request):
    with engine.begin() as conn:
        teacher = actor(conn, request, "teacher")
        own_course(conn, course_id, teacher)
        conn.execute(text("insert into b1id.class_sessions (course_id) values (:c) on conflict do nothing"),
                     {"c": str(course_id)})
        sid = conn.execute(text("select id from b1id.class_sessions where course_id = :c and closed_at is null"),
                           {"c": str(course_id)}).scalar_one()
    return {"id": str(sid)}


@router.post("/sessions/{session_id}/close")
def close_session(session_id: UUID, request: Request):
    with engine.begin() as conn:
        teacher = actor(conn, request, "teacher")
        own_session(conn, session_id, teacher)
        conn.execute(text("update b1id.class_sessions set closed_at = now() where id = :s and closed_at is null"),
                     {"s": str(session_id)})
    return {"ok": True}


@router.post("/sessions/{session_id}/checkin")
def checkin(session_id: UUID, body: CheckinBody, request: Request):
    """The teacher's camera recognised `user_id` among this course's students (1:N limited to the roster)."""
    with engine.begin() as conn:
        teacher = actor(conn, request, "teacher")
        session = own_session(conn, session_id, teacher)
        if session.closed_at:
            return {"kind": "closed"}
        enrolled = conn.execute(text("select 1 from b1id.enrollments where course_id = :c and user_id = :u"),
                                {"c": str(session.course_id), "u": str(body.user_id)}).first()
        if not enrolled:
            return {"kind": "not-enrolled"}
        row = conn.execute(text(
            "insert into b1id.attendance (session_id, user_id, status, method) values (:s, :u, "
            " case when now() - :o > make_interval(mins => :m) then 'late' else 'present' end, :me) "
            "on conflict do nothing returning status, at"),
            {"s": str(session_id), "u": str(body.user_id), "o": session.opened_at, "m": LATE_AFTER_MINUTES,
             "me": body.method}).first()
        if row:
            return {"kind": "ok", "status": row.status, "at": iso(row.at)}
        prev = conn.execute(text("select status, at from b1id.attendance where session_id = :s and user_id = :u"),
                            {"s": str(session_id), "u": str(body.user_id)}).one()
        return {"kind": "already", "status": prev.status, "at": iso(prev.at)}


@router.put("/sessions/{session_id}/attendance/{user_id}")
def set_status(session_id: UUID, user_id: UUID, body: StatusBody, request: Request):
    """Teacher correction. status null clears the record."""
    with engine.begin() as conn:
        teacher = actor(conn, request, "teacher")
        session = own_session(conn, session_id, teacher)
        if not conn.execute(text("select 1 from b1id.enrollments where course_id = :c and user_id = :u"),
                            {"c": str(session.course_id), "u": str(user_id)}).first():
            raise HTTPException(404, "student_not_found")
        if body.status is None:
            conn.execute(text("delete from b1id.attendance where session_id = :s and user_id = :u"),
                         {"s": str(session_id), "u": str(user_id)})
        else:
            conn.execute(text(
                "insert into b1id.attendance (session_id, user_id, status, method, edited) values (:s, :u, :st, 'manual', true) "
                "on conflict (session_id, user_id) do update set status = :st, edited = true"),
                {"s": str(session_id), "u": str(user_id), "st": body.status})
    return {"ok": True}
