from fastapi.testclient import TestClient

from app.main import app


def test_health_reports_database():
    body = TestClient(app).get("/health").json()
    assert body["database"] in {"ok", "unavailable"}
    assert body["status"] == ("ok" if body["database"] == "ok" else "degraded")
