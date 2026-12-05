"""Palm inference for the backend: HOG + cosine similarity on 96x96 grayscale ROIs. numpy only.

Pipeline: ROI (cropped in the browser) -> quality gate -> lighting normalisation -> HOG -> L2 normalisation -> cosine -> threshold.
Enrollment stores the L2-normalised mean of several HOG vectors. No model is trained when someone enrolls.
Raw ROIs are processed in memory and are not stored by this module.

Thresholds come from `python -m bioone_ai.palm.evaluate` (research/results/palm/report.json, method
"HOG + cosine (mean template)", calibration split of 500 palms, target FAR/FPIR 0.1%). They were calibrated on
Tongji ROI images from a dedicated device, NOT on webcam frames: re-calibrate on webcam captures before trusting them.
"""
import base64

import numpy as np

from .hog import IMAGE_SIZE, hog_unit

MODEL_NAME = "palm-hog-cosine-v2"  # new name: v1 templates (no lighting normalisation) are not comparable and must be ignored
MODEL_VERSION = "hog96-v2"  # bump when HOG settings, ROI size or preprocessing change: templates become incompatible
FEATURE_DIM = 4356

VERIFY_THRESHOLD = 0.716    # 1:1 pairwise, FAR 0.1% on the calibration split
IDENTIFY_THRESHOLD = 0.753  # 1:N, FPIR 0.1% on the calibration split (gallery of 500 palms)
# "HOG + cosine (max of 10 vectors)" in report.json: score = best of the mean template and the individual enrollment
# samples. Lower FRR (2.5% vs 6% on the calibration split) at the same 0.1% FAR, with its own thresholds.
VERIFY_THRESHOLD_MAX = 0.683
IDENTIFY_THRESHOLD_MAX = 0.718
IDENTIFY_MARGIN = 0.02      # GUESS: best must beat the runner-up by this much; not calibrated
ENROLL_CONSISTENCY = 0.70   # GUESS for webcam: lowest cosine between an enrollment sample and the mean template. Tongji: a different palm's mean reaches 0.71 at p99, own-mean minimum is 0.78 at p1

# Capture-quality gates (GUESS for webcam; Tongji statistics in report.json -> image_quality).
MIN_STD = 8.0
MIN_BRIGHTNESS, MAX_BRIGHTNESS = 20.0, 235.0
MIN_SHARPNESS = 5.0  # variance of the Laplacian on the 96x96 ROI


def embed(rois: np.ndarray) -> np.ndarray:
    """rois: (n, 96, 96) uint8 -> (n, 4356) float32, each row L2-normalised."""
    if rois.ndim != 3 or rois.shape[1:] != (IMAGE_SIZE, IMAGE_SIZE) or rois.dtype != np.uint8:
        raise ValueError("ROIs must be uint8 arrays of shape (n, 96, 96).")
    return np.stack([hog_unit(roi) for roi in rois])


def template(vectors: np.ndarray) -> np.ndarray:
    """Enrollment template: L2-normalised mean of the enrollment vectors."""
    mean = vectors.mean(axis=0)
    return (mean / max(float(np.linalg.norm(mean)), 1e-12)).astype(np.float32)


def score(probe: np.ndarray, enrolled: np.ndarray) -> float:
    """Cosine similarity of two L2-normalised vectors, in [-1, 1] (HOG vectors are non-negative, so ~[0, 1])."""
    return float(np.dot(probe, enrolled))


def sharpness(roi: np.ndarray) -> float:
    """Variance of the Laplacian: low means blurry."""
    g = roi.astype(np.float32)
    laplacian = 4 * g[1:-1, 1:-1] - g[:-2, 1:-1] - g[2:, 1:-1] - g[1:-1, :-2] - g[1:-1, 2:]
    return float(laplacian.var())


def quality(roi: np.ndarray) -> tuple[bool, str]:
    """Capture checks on one ROI. Returns (ok, reason) with reason in ok/flat/too_dark/too_bright/blurry."""
    mean, std = float(roi.mean()), float(roi.std())
    if std < MIN_STD:
        return False, "flat"
    if mean < MIN_BRIGHTNESS:
        return False, "too_dark"
    if mean > MAX_BRIGHTNESS:
        return False, "too_bright"
    if sharpness(roi) < MIN_SHARPNESS:
        return False, "blurry"
    return True, "ok"


def pack_vectors(vectors: np.ndarray) -> list[str]:
    """Enrollment samples for storage: float16 bytes, base64 (8.7 KB each instead of ~40 KB as JSON numbers)."""
    return [base64.b64encode(v.astype(np.float16).tobytes()).decode() for v in vectors]


def unpack_vectors(packed: list[str] | None) -> np.ndarray:
    if not packed:
        return np.empty((0, FEATURE_DIM), dtype=np.float32)
    vectors = np.stack([np.frombuffer(base64.b64decode(p), dtype=np.float16).astype(np.float32) for p in packed])
    return vectors / np.maximum(np.linalg.norm(vectors, axis=1, keepdims=True), 1e-12)


def best_score(probe: np.ndarray, mean: np.ndarray, samples: np.ndarray) -> tuple[float, bool]:
    """(score, used_samples): the best cosine over the mean template and the stored samples, if any."""
    if len(samples) == 0:
        return score(probe, mean), False
    return max(score(probe, mean), float((samples @ probe).max())), True
