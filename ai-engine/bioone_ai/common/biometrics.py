"""Biometric error rates from raw score arrays (higher score = more similar).

FAR  = impostor attempts accepted / all impostor attempts
FRR  = genuine attempts rejected / all genuine attempts
TAR  = 1 - FRR
Accept rule everywhere: score >= threshold.
"""
import numpy as np


def far_at(impostor: np.ndarray, threshold: float) -> float:
    return float(np.mean(impostor >= threshold))


def frr_at(genuine: np.ndarray, threshold: float) -> float:
    return float(np.mean(genuine < threshold))


def threshold_at_far(impostor: np.ndarray, target_far: float) -> float:
    """Lowest threshold whose FAR on `impostor` is <= target_far (so it also minimises FRR).

    Calibration only: call it on the calibration split, never on the final test split.
    """
    ordered = np.sort(impostor)[::-1]
    allowed = int(np.floor(target_far * len(ordered)))  # impostors that may still be accepted
    if allowed >= len(ordered):
        return float(ordered[-1])
    return float(np.nextafter(ordered[allowed], np.inf))  # strictly above the (allowed+1)-th highest score


def sweep(genuine: np.ndarray, impostor: np.ndarray, points: int = 1000):
    """FAR/FRR over a threshold grid. Returns (thresholds, far, frr)."""
    low = min(genuine.min(), impostor.min())
    high = max(genuine.max(), impostor.max())
    thresholds = np.linspace(low, high, points)
    imp, gen = np.sort(impostor), np.sort(genuine)
    far = 1 - np.searchsorted(imp, thresholds, side="left") / len(imp)
    frr = np.searchsorted(gen, thresholds, side="left") / len(gen)
    return thresholds, far, frr


def eer(genuine: np.ndarray, impostor: np.ndarray) -> tuple[float, float]:
    """Equal error rate and the threshold where FAR and FRR cross."""
    thresholds, far, frr = sweep(genuine, impostor, points=4000)
    i = int(np.argmin(np.abs(far - frr)))
    return float((far[i] + frr[i]) / 2), float(thresholds[i])


def wilson(successes: int, total: int, z: float = 1.96) -> tuple[float, float]:
    """95% Wilson interval for a rate. Impostor pairs share images, so treat it as optimistic."""
    if total == 0:
        return 0.0, 1.0
    p = successes / total
    denom = 1 + z * z / total
    centre = (p + z * z / (2 * total)) / denom
    half = z * np.sqrt(p * (1 - p) / total + z * z / (4 * total * total)) / denom
    return float(max(0.0, centre - half)), float(min(1.0, centre + half))


def latency_stats(samples_ms) -> dict:
    s = np.asarray(samples_ms, dtype=float)
    return {"n": int(len(s)), "mean_ms": float(s.mean()), "median_ms": float(np.median(s)),
            "p95_ms": float(np.percentile(s, 95))}
