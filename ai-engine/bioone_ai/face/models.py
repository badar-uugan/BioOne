"""Face embedders. Both return L2-normalised vectors from aligned RGB uint8 crops."""
import io
import urllib.request
import zipfile

import numpy as np
import torch

from ..paths import CHECKPOINTS

BUFFALO_SC_URL = "https://github.com/deepinsight/insightface/releases/download/v0.7/buffalo_sc.zip"
ARCFACE_FILE = CHECKPOINTS / "face" / "w600k_mbf.onnx"


def _l2(x: np.ndarray) -> np.ndarray:
    return x / np.maximum(np.linalg.norm(x, axis=1, keepdims=True), 1e-12)


class ArcFaceMobile:
    """ArcFace MobileFaceNet trained on WebFace600K (insightface buffalo_sc). 112x112 input, 512-d.

    Pretrained weights are for non-commercial research use only (insightface terms).
    """

    name = "ArcFace MobileFaceNet (w600k_mbf)"
    crop = "arcface"
    size = 112

    def __init__(self):
        import onnxruntime as ort

        if not ARCFACE_FILE.is_file():
            ARCFACE_FILE.parent.mkdir(parents=True, exist_ok=True)
            with urllib.request.urlopen(BUFFALO_SC_URL, timeout=120) as response:
                archive = zipfile.ZipFile(io.BytesIO(response.read()))
            ARCFACE_FILE.write_bytes(archive.read("w600k_mbf.onnx"))
        self.session = ort.InferenceSession(str(ARCFACE_FILE), providers=["CPUExecutionProvider"])
        self.input = self.session.get_inputs()[0].name

    def embed(self, crops: np.ndarray) -> np.ndarray:
        batch = (crops.astype(np.float32) - 127.5) / 127.5
        batch = np.ascontiguousarray(batch.transpose(0, 3, 1, 2))
        return _l2(self.session.run(None, {self.input: batch})[0])


class FaceNetVGGFace2:
    """InceptionResnetV1 pretrained on VGGFace2 (facenet-pytorch). 160x160 input, 512-d."""

    name = "FaceNet InceptionResnetV1 (VGGFace2)"
    crop = "box"
    size = 160

    def __init__(self):
        from facenet_pytorch import InceptionResnetV1

        self.net = InceptionResnetV1(pretrained="vggface2").eval()

    @torch.inference_mode()
    def embed(self, crops: np.ndarray) -> np.ndarray:
        batch = torch.from_numpy(crops).permute(0, 3, 1, 2).float()
        batch = (batch - 127.5) / 128.0
        return _l2(self.net(batch).numpy())
