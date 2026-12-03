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
    # Demo wallet. Fictional money only: never connect this to a bank or card.
    demo_starting_balance: int = 50_000
    payment_session_ttl_seconds: int = 120
    max_biometric_attempts: int = 5  # per payment session and modality
    # Biometric thresholds. Defaults are the calibrated values in ai-engine; override after webcam calibration.
    palm_verify_threshold: float | None = None
    palm_identify_threshold: float | None = None
    face_verify_threshold: float | None = None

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
