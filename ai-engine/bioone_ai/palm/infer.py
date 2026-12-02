"""Palm inference for the backend: embeddings from 96x96 grayscale ROIs and pair scoring.

Only needs numpy, torch (CPU), joblib and scikit-learn. Checkpoints are written by bioone_ai.palm.run.
Raw ROIs are processed in memory and are not stored by this module.
"""
import hashlib
from dataclasses import dataclass
from functools import lru_cache

import joblib
import numpy as np
import torch

from ..paths import CHECKPOINTS
from .data import IMAGE_SIZE
from .models import PalmEncoder, hog

HOG_FILE = CHECKPOINTS / "palm_hog.joblib"
CNN_FILE = CHECKPOINTS / "palm_siamese.pt"


class PalmModelUnavailable(RuntimeError):
    """Checkpoints are missing; callers must fail closed instead of simulating a match."""


@dataclass(frozen=True)
class PalmModels:
    logistic: object
    hog_threshold: float
    encoder: PalmEncoder
    cnn_threshold: float
    version: str  # short hash of both checkpoints


@lru_cache(maxsize=1)
def load_models() -> PalmModels:
    if not (HOG_FILE.is_file() and CNN_FILE.is_file()):
        raise PalmModelUnavailable("Palm checkpoints not found. Run: python -m bioone_ai.palm.run")
    hog_checkpoint = joblib.load(HOG_FILE)
    cnn_checkpoint = torch.load(CNN_FILE, map_location="cpu", weights_only=True)
    if hog_checkpoint["roi_size"] != IMAGE_SIZE or cnn_checkpoint["roi_size"] != IMAGE_SIZE:
        raise PalmModelUnavailable("Palm checkpoints use a different ROI size.")
    encoder = PalmEncoder()
    encoder.load_state_dict(cnn_checkpoint["state_dict"])
    encoder.eval()
    digest = hashlib.sha256(HOG_FILE.read_bytes() + CNN_FILE.read_bytes()).hexdigest()[:12]
    return PalmModels(hog_checkpoint["model"], float(hog_checkpoint["threshold"]),
                      encoder, float(cnn_checkpoint["threshold"]), digest)


def embed(rois: np.ndarray, models: PalmModels | None = None) -> tuple[np.ndarray, np.ndarray]:
    """rois: (n, 96, 96) uint8. Returns (cnn_embeddings (n, 64), hog_vectors (n, 4356))."""
    models = models or load_models()
    if rois.ndim != 3 or rois.shape[1:] != (IMAGE_SIZE, IMAGE_SIZE) or rois.dtype != np.uint8:
        raise ValueError("ROIs must be uint8 arrays of shape (n, 96, 96).")
    with torch.inference_mode():
        batch = torch.from_numpy(np.ascontiguousarray(rois)).unsqueeze(1).float() / 255
        cnn = models.encoder(batch).numpy()
    return cnn, np.stack([hog(roi) for roi in rois])


def cnn_score(a: np.ndarray, b: np.ndarray) -> float:
    return float(np.dot(a, b))


def hog_score(a: np.ndarray, b: np.ndarray, models: PalmModels | None = None) -> float:
    models = models or load_models()
    return float(models.logistic.predict_proba(np.abs(a - b).reshape(1, -1))[0, 1])


def quality(roi: np.ndarray) -> tuple[bool, str]:
    """Cheap capture checks: not blank, not blown out or black, has some texture."""
    mean, std = float(roi.mean()), float(roi.std())
    if std < 8:
        return False, "flat"
    if mean < 20 or mean > 235:
        return False, "exposure"
    return True, "ok"
