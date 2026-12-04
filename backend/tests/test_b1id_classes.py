"""B1ID classroom attendance: roles, courses, join code, check-in."""
from fastapi.testclient import TestClient

from app.main import app

from .test_login_identify import fresh_rate_limits, register  # noqa: F401
from .test_register_palm import client  # noqa: F401


def signed_in(data):
    c = TestClient(app)
    assert c.post("/api/auth/login", json={"login": data["email"], "password": data["password"]}).status_code == 200
    return c


def test_teacher_creates_class_student_joins_and_checks_in(client):
    t_data, t_id = register(client, services=["b1id"], b1id_role="teacher")
    s_data, s_id = register(client, services=["b1id"], b1id_role="student", b1id_student_id="23B1NUM1047")
    teacher, student = signed_in(t_data), signed_in(s_data)
    assert student.get("/api/auth/me").json()["b1id_role"] == "student"

    assert student.post("/api/b1id/courses", json={"code": "m1", "title": "Math"}).status_code == 403
    created = teacher.post("/api/b1id/courses", json={"code": "math-201", "title": "Calculus"})
    assert created.status_code == 201
    course_id, code = created.json()["id"], created.json()["join_code"]

    assert teacher.post("/api/b1id/courses/join", json={"join_code": code}).status_code == 403
    assert student.post("/api/b1id/courses/join", json={"join_code": "ZZZZZZ"}).status_code == 404
    assert student.post("/api/b1id/courses/join", json={"join_code": code.lower()}).status_code == 200

    sid = teacher.post(f"/api/b1id/courses/{course_id}/sessions").json()["id"]
    done = teacher.post(f"/api/b1id/sessions/{sid}/checkin", json={"user_id": s_id, "method": "palm"}).json()
    assert done["kind"] == "ok" and done["status"] == "present"
    assert teacher.post(f"/api/b1id/sessions/{sid}/checkin", json={"user_id": s_id, "method": "palm"}).json()["kind"] == "already"
    assert teacher.post(f"/api/b1id/sessions/{sid}/checkin", json={"user_id": t_id, "method": "palm"}).json()["kind"] == "not-enrolled"

    detail = teacher.get(f"/api/b1id/courses/{course_id}").json()
    assert detail["students"][0]["student_id"] == "23B1NUM1047" and detail["sessions"][0]["records"][s_id]["status"] == "present"
    mine = student.get(f"/api/b1id/courses/{course_id}").json()
    assert "students" not in mine and "join_code" not in mine

    # Another teacher cannot see or open this course.
    other_data, _ = register(client, services=["b1id"], b1id_role="teacher")
    other = signed_in(other_data)
    assert other.get(f"/api/b1id/courses/{course_id}").status_code == 404
    assert other.post(f"/api/b1id/courses/{course_id}/sessions").status_code == 404

    assert teacher.post(f"/api/b1id/sessions/{sid}/close").status_code == 200
    assert teacher.post(f"/api/b1id/sessions/{sid}/checkin", json={"user_id": s_id, "method": "face"}).json()["kind"] == "closed"


def test_b1id_requires_a_role_and_pay_only_has_none(client):
    data = {"services": ["b1id"]}
    from .test_register_palm import body
    assert client.post("/api/auth/register", json=body(**data)).status_code == 422
    pay_data, _ = register(client)
    assert signed_in(pay_data).get("/api/b1id/courses").status_code == 403
