"""Settings an admin can change at runtime (core.app_settings). Order: database override, environment, calibrated default."""
import time

from sqlalchemy import text

from bioone_ai.palm import infer

from .config import settings
from .db import engine

PALM_KEYS = ("palm_verify_threshold", "palm_identify_threshold")
# Read once per TTL instead of once per lookup: on the hosted database each read is a ~0.35 s round trip.
# shortcut: another worker process sees an admin change up to CACHE_TTL seconds late; fine for a single-process demo.
CACHE_TTL = 10.0
_cache: tuple[float, dict[str, str]] | None = None


def forget() -> None:
    """Drop the cached overrides (after an admin writes core.app_settings)."""
    global _cache
    _cache = None


def override(key: str) -> float | None:
    global _cache
    if _cache is None or time.monotonic() - _cache[0] > CACHE_TTL:
        with engine.connect() as conn:
            rows = dict(conn.execute(text("select key, value from core.app_settings")).all())
        _cache = (time.monotonic(), rows)
    value = _cache[1].get(key)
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
