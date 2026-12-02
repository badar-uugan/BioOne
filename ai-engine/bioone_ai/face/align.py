"""Face detection (MTCNN) and landmark-based alignment shared by all face models."""
from pathlib import Path

import numpy as np
from PIL import Image
from skimage.transform import SimilarityTransform

# ArcFace 112x112 reference landmarks: left eye, right eye, nose, left mouth, right mouth.
ARCFACE_TEMPLATE = np.array(
    [[38.2946, 51.6963], [73.5318, 51.5014], [56.0252, 71.7366], [41.5493, 92.3655], [70.7299, 92.2041]],
    dtype=np.float32,
)


def detect_all(paths, cache: Path, batch: int = 32):
    """Return boxes (N,4) and landmarks (N,5,2) for the face nearest the image centre.

    Rows with no detection are NaN. Results are cached because detection dominates run time.
    """
    if cache.is_file():
        stored = np.load(cache)
        if stored["boxes"].shape[0] == len(paths):
            return stored["boxes"], stored["points"]
    from facenet_pytorch import MTCNN

    mtcnn = MTCNN(keep_all=True, device="cpu", post_process=False)
    boxes = np.full((len(paths), 4), np.nan, dtype=np.float32)
    points = np.full((len(paths), 5, 2), np.nan, dtype=np.float32)
    for start in range(0, len(paths), batch):
        images = [Image.open(p).convert("RGB") for p in paths[start:start + batch]]
        found_boxes, _, found_points = mtcnn.detect(images, landmarks=True)
        for offset, (image, b, p) in enumerate(zip(images, found_boxes, found_points)):
            if b is None:
                continue
            b = np.asarray(b, dtype=np.float32)
            p = np.asarray(p, dtype=np.float32)
            centre = np.array(image.size) / 2
            distance = np.linalg.norm((b[:, :2] + b[:, 2:]) / 2 - centre, axis=1)
            best = int(np.argmin(distance))
            boxes[start + offset] = b[best]
            points[start + offset] = p[best]
        if start % (batch * 20) == 0:
            print(f"detected {start}/{len(paths)}", flush=True)
    cache.parent.mkdir(parents=True, exist_ok=True)
    np.savez(cache, boxes=boxes, points=points)
    return boxes, points


def align_arcface(image: Image.Image, landmarks: np.ndarray) -> np.ndarray:
    """Warp to the 112x112 ArcFace template. Returns uint8 RGB (112,112,3)."""
    transform = SimilarityTransform()
    transform.estimate(landmarks, ARCFACE_TEMPLATE)
    matrix = transform.params[:2]
    inverse = np.linalg.inv(transform.params)[:2]
    return np.asarray(image.transform((112, 112), Image.Transform.AFFINE, tuple(inverse.ravel()),
                                      resample=Image.Resampling.BILINEAR))


def crop_box(image: Image.Image, box: np.ndarray, size: int = 160) -> np.ndarray:
    """Square-free crop of the detected box resized to size×size (FaceNet input). uint8 RGB."""
    x1, y1, x2, y2 = [float(v) for v in box]
    return np.asarray(image.crop((x1, y1, x2, y2)).resize((size, size), Image.Resampling.BILINEAR))


def centre_crop(image: Image.Image, size: int) -> np.ndarray:
    """Fallback when no face is detected: central 50% of the image."""
    w, h = image.size
    box = (w * 0.25, h * 0.25, w * 0.75, h * 0.75)
    return np.asarray(image.crop(box).resize((size, size), Image.Resampling.BILINEAR))
