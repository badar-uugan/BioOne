from fastapi import FastAPI
from sqlalchemy import text

from .db import engine

app = FastAPI(title="BioOne API", version="0.1.0")


@app.get("/health")
def health() -> dict:
    try:
        with engine.connect() as connection:
            connection.execute(text("select 1"))
        database = "ok"
    except Exception:
        database = "unavailable"
    return {"status": "ok" if database == "ok" else "degraded", "database": database}
