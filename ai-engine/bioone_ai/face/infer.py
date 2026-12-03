"""Face inference for the backend: ArcFace embeddings from already aligned 112x112 RGB crops.

Needs only numpy and onnxruntime. The caller (browser) detects the face, aligns it to the ArcFace
5-point template and sends the 112x112 crop; raw frames never reach this module or the database.
"""
import hashlib
from dataclasses import dataclass
from functools import lru_cache

import numpy as np

from ..paths import CHECKPOINTS

ARCFACE_FILE = CHECKPOINTS / "face" / "w600k_mbf.onnx"
CROP_SIZE = 112
MODEL_NAME = "face-arcface-mbf"

# Cosine thresholds measured on all 6000 LFW pairs (ArcFace MobileFaceNet, MTCNN alignment):
#   VERIFY   maximises TPR-FPR (FMR 0.23%, FNMR 0.40%), for 1:1 checks against a known account.
#   IDENTIFY is the strictest tested point (0 false matches in 3000 impostor pairs, FNMR 1.13%),
#            for 1:N search where false matches grow with gallery size.
# LFW is web photos, not webcam frames: recalibrate on webcam captures before trusting these.
VERIFY_THRESHOLD = 0.212
IDENTIFY_THRESHOLD = 0.312
# Webcam captures (dim light, blur) score impostors far higher than LFW did, and a wrong match here
# debits somebody else's wallet. The POS/classroom path therefore uses stricter, webcam-oriented
# values than the LFW-calibrated ones above. GUESS: recalibrate on real webcam captures.
WEBCAM_IDENTIFY_THRESHOLD = 0.42
WEBCAM_IDENTIFY_MARGIN = 0.10   # best score must beat the runner-up by this much
PROBE_CONSISTENCY = 0.45        # every probe frame must resemble the others (same person, not a blur)
ENROLL_CONSISTENCY = 0.40


class FaceModelUnavailable(RuntimeError):
    """The ONNX file is missing; callers must fail closed instead of simulating a match."""


@dataclass(frozen=True)
class FaceModel:
    session: object
    input_name: str
    version: str  # short hash of the weights


@lru_cache(maxsize=1)
def load_model() -> FaceModel:
    if not ARCFACE_FILE.is_file():
        raise FaceModelUnavailable("Face weights not found. Run: python -m bioone_ai.face.run")
    import onnxruntime as ort

    session = ort.InferenceSession(str(ARCFACE_FILE), providers=["CPUExecutionProvider"])
    digest = hashlib.sha256(ARCFACE_FILE.read_bytes()).hexdigest()[:12]
    return FaceModel(session, session.get_inputs()[0].name, digest)


def quality(crop: np.ndarray) -> tuple[bool, dict]:
    """Cheap sanity check on one 112x112x3 crop: not too dark/bright, not flat or blurred."""
    gray = crop.astype(np.float32).mean(axis=2)
    brightness = float(gray.mean())
    contrast = float(gray.std())
    sharpness = float(np.var(np.diff(gray, axis=0)) + np.var(np.diff(gray, axis=1)))
    ok = 65 <= brightness <= 205 and contrast >= 32 and sharpness >= 45
    return ok, {"brightness": brightness, "contrast": contrast, "sharpness": sharpness}


def embed(crops: np.ndarray, model: FaceModel | None = None) -> np.ndarray:
    """crops: (n, 112, 112, 3) uint8 RGB. Returns L2-normalised (n, 512) float32."""
    model = model or load_model()
    if crops.ndim != 4 or crops.shape[1:] != (CROP_SIZE, CROP_SIZE, 3) or crops.dtype != np.uint8:
        raise ValueError("Crops must be uint8 arrays of shape (n, 112, 112, 3).")
    batch = np.ascontiguousarray(((crops.astype(np.float32) - 127.5) / 127.5).transpose(0, 3, 1, 2))
    out = model.session.run(None, {model.input_name: batch})[0]
    return (out / np.maximum(np.linalg.norm(out, axis=1, keepdims=True), 1e-12)).astype(np.float32)


def score(probe: np.ndarray, template: np.ndarray) -> float:
    """Cosine similarity of two L2-normalised embeddings."""
    return float(np.dot(probe, template))
