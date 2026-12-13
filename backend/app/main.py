from fastapi import FastAPI
from sqlalchemy import text

from .admin import router as admin_router
from .api import router
from .profile import router as profile_router
from .attend import router as attend_router
from .b1pass import router as b1pass_router
from .b1care import router as b1care_router
from .face import router as face_router
from .pay import router as pay_router, wallet_router
from .db import engine

app = FastAPI(title="BioOne API", version="0.1.0")
app.include_router(router)
app.include_router(profile_router)
app.include_router(face_router)
app.include_router(pay_router)
app.include_router(wallet_router)
app.include_router(attend_router)
app.include_router(b1pass_router)
app.include_router(b1care_router)
app.include_router(admin_router)


@app.get("/api/health")
@app.get("/health")
def health() -> dict:
    try:
        with engine.connect() as connection:
            connection.execute(text("select 1"))
        database = "ok"
    except Exception:
        database = "unavailable"
    return {"status": "ok" if database == "ok" else "degraded", "database": database}
