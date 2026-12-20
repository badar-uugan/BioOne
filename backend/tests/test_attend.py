"""B1Attend on the server: roster by student ID, open/close sessions, palm 1:N check-in over the class roster only,
manual corrections and the student's own view. Real Tongji palms, local Postgres."""
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import text

from app import security
from app.db import engine
from app.main import app

from .test_register_palm import body, needs_data, roi

pytestmark = needs_data
COURSE, OTHER = "CS-205", "SE-240"


@pytest.fixture(autouse=True)
def clean():
    security._hits.clear()
    with engine.begin() as conn:
        conn.execute(text("delete from b1attend.class_sessions where course_id in (:a, :b)"), {"a": COURSE, "b": OTHER})
        conn.execute(text("delete from b1attend.roster where course_id in (:a, :b)"), {"a": COURSE, "b": OTHER})
    yield
    security._hits.clear()


@pytest.fixture(scope="module")
def students():
    """Two B1Attend students with palms enrolled (Tongji 61 and 62), plus their login clients. Deleted afterwards."""
    out = {}
    try:
        for key, palm in (("a", 61), ("b", 62)):
            security._hits.clear()
            c = TestClient(app)
            data = body(services=["b1attend"], full_name=f"Attend {key}")
            r = c.post("/api/auth/register", json=data)
            assert r.status_code == 201, r.text
            assert c.post("/api/biometric/palm/enroll", json={"samples": [roi("session1", palm, k) for k in range(4)]}).status_code == 200
            assert c.post("/api/auth/login", json={"login": data["username"], "password": data["password"]}).status_code == 200
            out[key] = {"id": r.json()["user_id"], "sid": data["b1attend"]["student_id"], "palm": palm, "client": c}
        yield out
    finally:
        with engine.begin() as conn:
            for s in out.values():
                conn.execute(text("delete from core.users where id = :u"), {"u": s["id"]})


def add(c, course, student):
    return c.post(f"/api/b1attend/courses/{course}/roster", json={"university": "num", "student_id": student["sid"]})


def open_(c, course=COURSE):
    state = c.post(f"/api/b1attend/courses/{course}/sessions").json()
    return next(s for s in state["sessions"] if s["closed_at"] is None)["id"]


def scan(c, session_id, palm):
    return c.post(f"/api/b1attend/sessions/{session_id}/identify", json={"modality": "palm", "samples": [roi("session2", palm, 3)]})


def test_teacher_adds_and_removes_students_by_id(students):
    c = students["a"]["client"]  # teacher routes need a signed-in account
    first = add(c, COURSE, students["a"]).json()
    assert first["added"] is True and [s["student_id"] for s in first["course"]["roster"]] == [students["a"]["sid"]]
    assert add(c, COURSE, students["a"]).json()["added"] is False  # already on the roster
    assert c.post(f"/api/b1attend/courses/{COURSE}/roster", json={"university": "num", "student_id": "NOSUCH999"}).status_code == 404
    after = c.delete(f"/api/b1attend/courses/{COURSE}/roster/{students['a']['id']}").json()
    assert after["roster"] == []


def test_unknown_course_is_refused(students):
    assert students["a"]["client"].get("/api/b1attend/courses/XX-999").status_code == 404


def test_teacher_routes_need_a_signed_in_account():
    anon = TestClient(app)
    for method, path, *rest in (("get", f"/api/b1attend/courses/{COURSE}"), ("get", f"/api/b1attend/courses/{COURSE}/candidates"),
                         ("get", "/api/b1attend/students/ABCD1234"), ("get", f"/api/b1attend/courses/{COURSE}/requests"),
                         ("post", f"/api/b1attend/courses/{COURSE}/roster", {"university": "num", "student_id": "ABCD1234"}), ("post", f"/api/b1attend/courses/{COURSE}/sessions"),
                         ("post", "/api/b1attend/sessions/00000000-0000-0000-0000-000000000000/close"),
                         ("post", "/api/b1attend/requests/00000000-0000-0000-0000-000000000000/decide", {"approve": True}),
                         ("delete", f"/api/b1attend/courses/{COURSE}/roster/00000000-0000-0000-0000-000000000000"),
                         ("put", "/api/b1attend/sessions/00000000-0000-0000-0000-000000000000/records/00000000-0000-0000-0000-000000000000", {"status": None})):
        assert getattr(anon, method)(path, **({"json": rest[0]} if rest else {})).status_code == 401, path


def test_palm_check_in_searches_only_this_class(students):
    c = students["a"]["client"]
    add(c, COURSE, students["a"])
    add(c, OTHER, students["b"])  # b is in another class
    sid = open_(c)
    assert open_(c) == sid  # opening again returns the same open session
    hit = scan(c, sid, students["a"]["palm"]).json()
    assert hit["outcome"] == "ok" and hit["student_id"] == students["a"]["sid"] and hit["gallery_size"] == 1
    assert scan(c, sid, students["a"]["palm"]).json()["outcome"] == "already"  # one check-in per session
    miss = scan(c, sid, students["b"]["palm"]).json()
    assert miss["outcome"] == "no_match"  # b's palm is not searched in this class
    state = c.get(f"/api/b1attend/courses/{COURSE}").json()
    records = state["sessions"][0]["records"]
    assert list(records) == [students["a"]["id"]] and records[students["a"]["id"]]["method"] == "palm"


def test_closed_session_takes_no_check_ins_and_manual_edits_work(students):
    c = students["a"]["client"]
    add(c, COURSE, students["a"])
    sid = open_(c)
    c.post(f"/api/b1attend/sessions/{sid}/close")
    assert scan(c, sid, students["a"]["palm"]).status_code == 409
    state = c.put(f"/api/b1attend/sessions/{sid}/records/{students['a']['id']}", json={"status": "excused"}).json()
    record = state["sessions"][0]["records"][students["a"]["id"]]
    assert record["status"] == "excused" and record["edited"] is True and record["method"] == "manual"
    cleared = c.put(f"/api/b1attend/sessions/{sid}/records/{students['a']['id']}", json={"status": None}).json()
    assert cleared["sessions"][0]["records"] == {}


def test_session_left_open_on_another_day_ends_by_itself(students):
    """A check-in the teacher forgot to close shows as closed, refuses check-ins and does not block a new one."""
    c = students["a"]["client"]
    add(c, COURSE, students["a"])
    stale = open_(c)
    with engine.begin() as conn:
        conn.execute(text("update b1attend.class_sessions set opened_at = now() - interval '2 days' where id = :i"), {"i": stale})
    state = c.get(f"/api/b1attend/courses/{COURSE}").json()
    old = next(s for s in state["sessions"] if s["id"] == stale)
    assert old["closed_at"] is not None and old["closed_at"] - old["opened_at"] == 4 * 3600 * 1000
    assert scan(c, stale, students["a"]["palm"]).status_code == 409
    fresh = open_(c)
    assert fresh != stale


def test_student_sees_only_own_classes_and_records(students):
    teacher = students["b"]["client"]
    add(teacher, COURSE, students["a"])
    add(teacher, COURSE, students["b"])
    sid = open_(teacher)
    scan(teacher, sid, students["a"]["palm"])
    scan(teacher, sid, students["b"]["palm"])
    mine = students["a"]["client"].get("/api/b1attend/me").json()
    assert mine["student"]["student_id"] == students["a"]["sid"]
    course = next(item for item in mine["courses"] if item["course_id"] == COURSE)
    assert list(course["sessions"][0]["records"]) == [students["a"]["id"]]  # never a classmate's record
    assert TestClient(app).get("/api/b1attend/me").status_code == 401
