"""Palmprint models: HOG + logistic regression baseline and a Siamese CNN encoder."""
import numpy as np
import torch
from torch import nn
from torch.nn import functional as F

from .data import IMAGE_SIZE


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


class PalmEncoder(nn.Module):
    """Small CNN producing an L2-normalised 64-d embedding."""

    embedding_size = 64

    def __init__(self):
        super().__init__()
        self.layers = nn.Sequential(
            nn.Conv2d(1, 16, 5, padding=2), nn.ReLU(), nn.MaxPool2d(2),
            nn.Conv2d(16, 32, 3, padding=1), nn.ReLU(), nn.MaxPool2d(2),
            nn.Conv2d(32, 64, 3, padding=1), nn.ReLU(),
            nn.AdaptiveAvgPool2d((4, 4)), nn.Flatten(), nn.Linear(64 * 4 * 4, self.embedding_size),
        )

    def forward(self, batch):
        return F.normalize(self.layers(batch), dim=1)


def pick_device() -> torch.device:
    if torch.cuda.is_available():
        return torch.device("cuda")
    if torch.backends.mps.is_available():
        return torch.device("mps")
    return torch.device("cpu")
