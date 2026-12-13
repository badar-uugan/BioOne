from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from .config import settings

# No pool_pre_ping: on the hosted database every ping is a full round trip (~0.35 s) before each request. Connections are
# recycled before the pooler closes idle ones, and TCP keepalives notice a dead socket instead.
engine = create_engine(
    settings.database_url, pool_size=10, max_overflow=10, pool_recycle=180, pool_timeout=10,
    connect_args={"keepalives": 1, "keepalives_idle": 30, "keepalives_interval": 10, "keepalives_count": 3},
)
SessionLocal = sessionmaker(engine, expire_on_commit=False)
