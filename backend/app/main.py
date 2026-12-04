from fastapi import FastAPI
from sqlalchemy import text

from .api import router
from .face import router as face_router
from .pay import router as pay_router, wallet_router
from .b1id import router as b1id_router
from .db import engine

app = FastAPI(title="BioOne API", version="0.1.0")
app.include_router(router)
app.include_router(face_router)
app.include_router(pay_router)
app.include_router(wallet_router)
app.include_router(b1id_router)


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
