"""Palmprint models: HOG + logistic regression baseline and a Siamese CNN encoder."""
import numpy as np
import torch
from torch import nn
from torch.nn import functional as F

from .hog import hog  # noqa: F401  (re-exported: evaluation and training import it from here)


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
