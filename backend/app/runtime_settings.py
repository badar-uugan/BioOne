"""Settings an admin can change at runtime (core.app_settings). Order: database override, environment, calibrated default."""
from sqlalchemy import text

from bioone_ai.palm import infer

from .config import settings
from .db import engine

PALM_KEYS = ("palm_verify_threshold", "palm_identify_threshold")


def override(key: str) -> float | None:
    with engine.connect() as conn:
        value = conn.execute(text("select value from core.app_settings where key = :k"), {"k": key}).scalar()
    return float(value) if value is not None else None


def palm_thresholds(with_samples: bool) -> tuple[float, float]:
    """(verify, identify). One override applies to every palm scoring method; defaults differ per method."""
    verify = override("palm_verify_threshold")
    identify = override("palm_identify_threshold")
    if verify is None:
        verify = settings.palm_verify_threshold
    if identify is None:
        identify = settings.palm_identify_threshold
    if verify is None:
        verify = infer.VERIFY_THRESHOLD_MAX if with_samples else infer.VERIFY_THRESHOLD
    if identify is None:
        identify = infer.IDENTIFY_THRESHOLD_MAX if with_samples else infer.IDENTIFY_THRESHOLD
    return verify, identify
