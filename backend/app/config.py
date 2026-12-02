import secrets

from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    database_url: str = "postgresql+psycopg://bioone:bioone_dev@localhost:5544/bioone"
    # Signs the short-lived enrollment cookie. Unset: random per process, so cookies die on restart.
    secret_key: str = secrets.token_urlsafe(32)
    cookie_secure: bool = False  # set true behind HTTPS
    consent_version: str = "demo-2026-12"
    # Optional shared secret for /api/biometric/palm/identify (the POS). Empty: open, demo only.
    terminal_key: str = ""

    @field_validator("database_url")
    @classmethod
    def use_psycopg_driver(cls, value: str) -> str:
        # Hosted providers such as Supabase hand out "postgresql://" or "postgres://" URLs.
        # Only psycopg 3 is installed, so select it explicitly.
        for prefix in ("postgresql://", "postgres://"):
            if value.startswith(prefix):
                return "postgresql+psycopg://" + value[len(prefix):]
        return value


settings = Settings()
