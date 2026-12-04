"""Face inference: YuNet detection + SFace embeddings (OpenCV Zoo ONNX models, run through OpenCV).

Pipeline: RGB image (long side <= 640 px) -> YuNet face box + 5 landmarks -> OpenCV alignCrop ->
SFace 128-d embedding -> L2 normalisation -> cosine similarity -> threshold.

Both models are pretrained and not retrained here. Raw frames are decoded in memory and never stored.
Weights (git-ignored) go to ai-engine/checkpoints/face/:
  face_detection_yunet_2023mar.onnx    https://github.com/opencv/opencv_zoo/tree/main/models/face_detection_yunet
  face_recognition_sface_2021dec.onnx  https://github.com/opencv/opencv_zoo/tree/main/models/face_recognition_sface
"""
import hashlib
import threading
from dataclasses import dataclass
from functools import lru_cache

import cv2
import numpy as np

from ..paths import CHECKPOINTS

DETECTOR_FILE = CHECKPOINTS / "face" / "face_detection_yunet_2023mar.onnx"
RECOGNIZER_FILE = CHECKPOINTS / "face" / "face_recognition_sface_2021dec.onnx"
MODEL_NAME = "face-sface"
MODEL_FEATURE_DIM = 128
MAX_SIDE = 640

# Cosine thresholds. Only values written by `python -m bioone_ai.face.evaluate` belong here; see
# research/results/face/report.json for how each was obtained (and what it does not prove).
VERIFY_THRESHOLD = 0.342    # 1:1, FAR 0.1% over all 6000 LFW pairs (only 3000 impostor pairs: weak evidence). LFW, not webcam.
IDENTIFY_THRESHOLD = 0.45   # GUESS: stricter than VERIFY because 1:N false matches grow with gallery size (B1Attend terminal)
IDENTIFY_MARGIN = 0.08      # GUESS: best must beat the runner-up by this much
ENROLL_CONSISTENCY = 0.55   # GUESS: lowest cosine allowed between two enrollment frames of the same person

# Image-quality gates (GUESS, tune on real webcam captures; see docs/AI_MODELS.md).
MIN_DETECTION_SCORE = 0.80
MIN_FACE_PIXELS = 90        # shorter side of the face box after the 640 px resize
MIN_BRIGHTNESS, MAX_BRIGHTNESS = 55.0, 215.0
MIN_SHARPNESS = 40.0        # variance of the Laplacian on the 112x112 face crop
SECOND_FACE_RATIO = 0.35    # another face this large (area ratio) means "multiple faces"


class FaceModelUnavailable(RuntimeError):
    """Weights are missing; callers must fail closed instead of simulating a match."""


@dataclass(frozen=True)
class FaceModel:
    detector: object
    recognizer: object
    version: str  # short hash of both weight files
    lock: threading.Lock  # OpenCV detectors keep per-call state and are not thread-safe


@dataclass(frozen=True)
class FaceResult:
    ok: bool
    reason: str  # "ok", "no_face", "multiple_faces", "face_too_small", "too_dark", "too_bright", "blurry", "low_confidence"
    face: np.ndarray | None = None  # YuNet row: x, y, w, h, 5 landmarks (x, y), score
    metrics: dict | None = None


@lru_cache(maxsize=1)
def load_model() -> FaceModel:
    if not (DETECTOR_FILE.is_file() and RECOGNIZER_FILE.is_file()):
        raise FaceModelUnavailable("YuNet/SFace weights not found in ai-engine/checkpoints/face/")
    detector = cv2.FaceDetectorYN.create(str(DETECTOR_FILE), "", (MAX_SIDE, MAX_SIDE), MIN_DETECTION_SCORE * 0.6, 0.3, 20)
    recognizer = cv2.FaceRecognizerSF.create(str(RECOGNIZER_FILE), "")
    digest = hashlib.sha256(DETECTOR_FILE.read_bytes() + RECOGNIZER_FILE.read_bytes()).hexdigest()[:12]
    return FaceModel(detector, recognizer, digest, threading.Lock())


def decode(raw: bytes) -> np.ndarray:
    """JPEG/PNG bytes -> BGR image, long side reduced to MAX_SIDE (aspect ratio kept)."""
    image = cv2.imdecode(np.frombuffer(raw, np.uint8), cv2.IMREAD_COLOR)
    if image is None:
        raise ValueError("not an image")
    return shrink(image)


def shrink(image: np.ndarray) -> np.ndarray:
    long_side = max(image.shape[:2])
    if long_side <= MAX_SIDE:
        return image
    scale = MAX_SIDE / long_side
    return cv2.resize(image, (round(image.shape[1] * scale), round(image.shape[0] * scale)), interpolation=cv2.INTER_AREA)


def detect(image: np.ndarray, model: FaceModel | None = None) -> np.ndarray:
    """All detected faces as an (n, 15) array, best score first. Empty array when none."""
    model = model or load_model()
    with model.lock:
        model.detector.setInputSize((image.shape[1], image.shape[0]))
        _, faces = model.detector.detect(image)
    if faces is None:
        return np.empty((0, 15), np.float32)
    return faces[np.argsort(-faces[:, -1])]


def assess(image: np.ndarray, model: FaceModel | None = None) -> FaceResult:
    """Detect and quality-check. Returns the single usable face, or the reason to ask the customer to retry."""
    faces = [f for f in detect(image, model) if f[-1] >= MIN_DETECTION_SCORE]
    if not faces:
        return FaceResult(False, "no_face")
    best = faces[0]
    area = lambda f: float(f[2] * f[3])  # noqa: E731
    if len(faces) > 1 and area(faces[1]) >= SECOND_FACE_RATIO * area(best):
        return FaceResult(False, "multiple_faces")
    x, y, w, h = (int(round(v)) for v in best[:4])
    crop = image[max(y, 0):y + h, max(x, 0):x + w]
    metrics = {"face_px": float(min(w, h)), "detection_score": float(best[-1])}
    if crop.size == 0 or min(w, h) < MIN_FACE_PIXELS:
        return FaceResult(False, "face_too_small", best, metrics)
    gray = cv2.cvtColor(cv2.resize(crop, (112, 112), interpolation=cv2.INTER_AREA), cv2.COLOR_BGR2GRAY)
    metrics["brightness"] = float(gray.mean())
    metrics["sharpness"] = float(cv2.Laplacian(gray, cv2.CV_64F).var())
    if metrics["brightness"] < MIN_BRIGHTNESS:
        return FaceResult(False, "too_dark", best, metrics)
    if metrics["brightness"] > MAX_BRIGHTNESS:
        return FaceResult(False, "too_bright", best, metrics)
    if metrics["sharpness"] < MIN_SHARPNESS:
        return FaceResult(False, "blurry", best, metrics)
    return FaceResult(True, "ok", best, metrics)


def embed(image: np.ndarray, face: np.ndarray, model: FaceModel | None = None) -> np.ndarray:
    """Align on the YuNet landmarks and return the L2-normalised 128-d SFace embedding (float32)."""
    model = model or load_model()
    with model.lock:
        aligned = model.recognizer.alignCrop(image, face)
        feature = model.recognizer.feature(aligned)
    vector = feature.reshape(-1).astype(np.float32)
    return vector / max(float(np.linalg.norm(vector)), 1e-12)


def score(probe: np.ndarray, template: np.ndarray) -> float:
    """Cosine similarity of two L2-normalised embeddings, in [-1, 1]."""
    return float(np.dot(probe, template))
