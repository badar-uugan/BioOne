"""Verification metrics shared by palm and face evaluation."""
from dataclasses import dataclass

import numpy as np
from sklearn.metrics import roc_auc_score, roc_curve


@dataclass(frozen=True)
class Operating:
    threshold: float
    far: float  # false accept (match) rate on impostor pairs
    frr: float  # false reject (non-match) rate on genuine pairs


def pick_threshold(labels: np.ndarray, scores: np.ndarray) -> float:
    """Threshold maximising TPR - FPR. Call on validation pairs only."""
    fpr, tpr, thresholds = roc_curve(labels, scores)
    valid = np.flatnonzero(np.isfinite(thresholds))
    return float(thresholds[valid[np.argmax((tpr - fpr)[valid])]])


def operating_point(labels: np.ndarray, scores: np.ndarray, threshold: float) -> Operating:
    accepted = scores >= threshold
    return Operating(
        threshold=float(threshold),
        far=float(accepted[labels == 0].mean()),
        frr=float((~accepted[labels == 1]).mean()),
    )


def equal_error_rate(labels: np.ndarray, scores: np.ndarray) -> float:
    fpr, tpr, _ = roc_curve(labels, scores)
    frr = 1 - tpr
    i = int(np.nanargmin(np.abs(fpr - frr)))
    return float((fpr[i] + frr[i]) / 2)


def summarise(labels: np.ndarray, scores: np.ndarray, threshold: float) -> dict:
    point = operating_point(labels, scores, threshold)
    return {
        "threshold": point.threshold,
        "roc_auc": float(roc_auc_score(labels, scores)),
        "eer": equal_error_rate(labels, scores),
        "false_match_rate": point.far,
        "false_non_match_rate": point.frr,
        "accuracy": float(((scores >= threshold) == labels.astype(bool)).mean()),
    }
