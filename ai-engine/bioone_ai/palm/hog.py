"""HOG descriptor for 96x96 grayscale palm ROIs (numpy only, so the backend needs no torch).

The same function, cell size, block size and normalisation are used for enrollment, evaluation and inference.
"""
import numpy as np

IMAGE_SIZE = 96
CELL = 8
BINS = 9


def hog(image: np.ndarray) -> np.ndarray:
    dy, dx = np.gradient(image.astype(np.float32) / 255)
    strength = np.hypot(dx, dy)
    angle = np.mod(np.arctan2(dy, dx), np.pi)
    bins = np.minimum((angle * (9 / np.pi)).astype(int), 8)
    histograms = []
    for y in range(0, IMAGE_SIZE, 8):
        for x in range(0, IMAGE_SIZE, 8):
            cell = np.s_[y:y + 8, x:x + 8]
            histograms.append(np.bincount(bins[cell].ravel(), weights=strength[cell].ravel(), minlength=9))
    cells = np.array(histograms, dtype=np.float32).reshape(IMAGE_SIZE // 8, IMAGE_SIZE // 8, 9)
    blocks = np.lib.stride_tricks.sliding_window_view(cells, (2, 2), axis=(0, 1)).reshape(-1, 36)
    return (blocks / np.maximum(np.linalg.norm(blocks, axis=1, keepdims=True), 1e-6)).ravel()


def hog_unit(image: np.ndarray) -> np.ndarray:
    """HOG followed by L2 normalisation: the feature vector the cosine engine stores and compares."""
    vector = hog(image)
    return (vector / max(float(np.linalg.norm(vector)), 1e-12)).astype(np.float32)
