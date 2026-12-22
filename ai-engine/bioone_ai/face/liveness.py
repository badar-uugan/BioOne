"""Face liveness (presentation-attack detection): pretrained MiniFASNetV2 + MiniFASNetV1SE, run through ONNX Runtime.

Source: minivision-ai/Silent-Face-Anti-Spoofing (Apache-2.0), ONNX exports from huggingface.co/yakhyo/uniface-weights.
Not retrained or calibrated here. Each model sees an 80x80 BGR crop around the face box (scale 2.7 and 4.0, as
the original); their softmax outputs are averaged like the original test.py. Class 1 = real, 0 and 2 = spoof.
Trained on CelebA-Spoof-style data, not on our webcams: it lowers the risk of a printed photo or a phone screen,
it does not prove a live person. Weights (git-ignored) go to ai-engine/checkpoints/face/.
"""
import hashlib
from dataclasses import dataclass
from functools import lru_cache

import cv2
import numpy as np
import onnxruntime as ort

from ..paths import CHECKPOINTS

MODELS = ((CHECKPOINTS / "face" / "minifasnet_v2.onnx", 2.7), (CHECKPOINTS / "face" / "minifasnet_v1se.onnx", 4.0))
INPUT_SIZE = 80
# GUESS: the original decision rule (real wins the averaged softmax). Tune on consented webcam captures.
REAL_THRESHOLD = 0.5


class LivenessModelUnavailable(RuntimeError):
    """Weights are missing; callers must fail closed instead of skipping the check."""


@dataclass(frozen=True)
class Liveness:
    sessions: tuple
    version: str


@lru_cache(maxsize=1)
def load_liveness() -> Liveness:
    if not all(path.is_file() for path, _ in MODELS):
        raise LivenessModelUnavailable("MiniFASNet weights not found in ai-engine/checkpoints/face/")
    options = ort.SessionOptions()
    options.intra_op_num_threads = 1
    sessions = tuple((ort.InferenceSession(str(p), options, providers=["CPUExecutionProvider"]), s) for p, s in MODELS)
    digest = hashlib.sha256(b"".join(p.read_bytes() for p, _ in MODELS)).hexdigest()[:12]
    return Liveness(sessions, digest)


def crop(image: np.ndarray, box, scale: float) -> np.ndarray:
    """Square-ish context crop centred on the face box (x, y, w, h), scaled down to fit the image, resized to 80x80."""
    h_img, w_img = image.shape[:2]
    x, y, w, h = (float(v) for v in box[:4])
    scale = min((h_img - 1) / h, (w_img - 1) / w, scale)
    cx, cy, nw, nh = x + w / 2, y + h / 2, w * scale, h * scale
    x1, y1 = max(0, int(cx - nw / 2)), max(0, int(cy - nh / 2))
    x2, y2 = min(w_img - 1, int(cx + nw / 2)), min(h_img - 1, int(cy + nh / 2))
    return cv2.resize(image[y1:y2 + 1, x1:x2 + 1], (INPUT_SIZE, INPUT_SIZE))


def real_score(image: np.ndarray, face: np.ndarray, model: Liveness | None = None) -> float:
    """Probability (0..1) that the face in this BGR frame is a live person. `face`: YuNet row (x, y, w, h, ...)."""
    model = model or load_liveness()
    total = np.zeros(3, np.float64)
    for session, scale in model.sessions:
        tensor = np.transpose(crop(image, face, scale).astype(np.float32), (2, 0, 1))[None]  # no normalisation, as trained
        logits = session.run(None, {session.get_inputs()[0].name: tensor})[0][0].astype(np.float64)
        e = np.exp(logits - logits.max())
        total += e / e.sum()
    return float(total[1] / len(model.sessions))
