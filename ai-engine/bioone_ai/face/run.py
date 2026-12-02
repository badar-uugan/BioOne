"""Evaluate two pretrained face models on the LFW 10-fold protocol.

Usage (from ai-engine/):
    uv run python -m bioone_ai.face.download
    uv run python -m bioone_ai.face.run
Output: research/results/face/metrics.csv, test_roc.png
"""
import csv
from time import perf_counter

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt  # noqa: E402
import numpy as np  # noqa: E402
from PIL import Image  # noqa: E402
from sklearn.metrics import roc_auc_score, roc_curve  # noqa: E402

from ..common.metrics import equal_error_rate, operating_point, pick_threshold  # noqa: E402
from ..paths import DATASETS, RESULTS  # noqa: E402
from .align import align_arcface, centre_crop, crop_box, detect_all  # noqa: E402
from .data import load_lfw_pairs  # noqa: E402
from .models import ArcFaceMobile, FaceNetVGGFace2  # noqa: E402

CACHE = DATASETS / "face" / "cache"


def make_crop(model, image, box, points):
    if np.isnan(box).any():
        return centre_crop(image, model.size)
    if model.crop == "arcface":
        return align_arcface(image, points)
    return crop_box(image, box, model.size)


def embed_all(model, paths, boxes, points, batch=64):
    out = []
    for start in range(0, len(paths), batch):
        crops = []
        for i in range(start, min(start + batch, len(paths))):
            with Image.open(paths[i]) as raw:
                crops.append(make_crop(model, raw.convert("RGB"), boxes[i], points[i]))
        out.append(model.embed(np.stack(crops)))
    return np.concatenate(out)


def evaluate(labels, folds, scores):
    """10-fold protocol: threshold from the 9 other folds (validation), applied to the held-out fold."""
    rows = []
    for fold in np.unique(folds):
        test = folds == fold
        threshold = pick_threshold(labels[~test], scores[~test])
        point = operating_point(labels[test], scores[test], threshold)
        rows.append((point.far, point.frr, ((scores[test] >= threshold) == labels[test].astype(bool)).mean()))
    far, frr, accuracy = np.array(rows).T
    return {
        "accuracy": float(accuracy.mean()), "accuracy_std": float(accuracy.std()),
        "false_match_rate": float(far.mean()), "false_non_match_rate": float(frr.mean()),
        "roc_auc": float(roc_auc_score(labels, scores)), "eer": equal_error_rate(labels, scores),
    }


def main():
    lfw = load_lfw_pairs()
    print(f"unique images {len(lfw.paths)}, pairs {len(lfw.pairs)}")
    boxes, points = detect_all(lfw.paths, CACHE / "mtcnn_lfw.npz")
    missing = int(np.isnan(boxes[:, 0]).sum())
    print(f"no face detected in {missing}/{len(lfw.paths)} images (centre-crop fallback)")

    report, fig_ax = [], plt.subplots()
    fig, ax = fig_ax
    for model in (ArcFaceMobile(), FaceNetVGGFace2()):
        start = perf_counter()
        embeddings = embed_all(model, lfw.paths, boxes, points)
        scores = np.sum(embeddings[lfw.pairs[:, 0]] * embeddings[lfw.pairs[:, 1]], axis=1)
        # latency: one aligned crop through the network, excluding detection
        with Image.open(lfw.paths[0]) as raw:
            crop = make_crop(model, raw.convert("RGB"), boxes[0], points[0])[None]
        times = []
        for _ in range(60):
            t = perf_counter()
            model.embed(crop)
            times.append((perf_counter() - t) * 1000)
        row = {"model": model.name, "dataset": "LFW 10-fold", "pairs": len(lfw.pairs),
               "images_without_detection": missing, **evaluate(lfw.labels, lfw.folds, scores),
               "embed_p50_ms": float(np.median(times[10:])), "embed_p95_ms": float(np.percentile(times[10:], 95)),
               "total_s": perf_counter() - start}
        report.append(row)
        fpr, tpr, _ = roc_curve(lfw.labels, scores)
        ax.plot(fpr, tpr, label=model.name)
        print(row, flush=True)

    ax.set(xlabel="False match rate", ylabel="True match rate", title="Face verification, LFW pairs")
    ax.legend()
    out = RESULTS / "face"
    out.mkdir(parents=True, exist_ok=True)
    fig.savefig(out / "test_roc.png", dpi=180, bbox_inches="tight")
    with (out / "metrics.csv").open("w", newline="") as file:
        writer = csv.DictWriter(file, fieldnames=list(report[0]))
        writer.writeheader()
        writer.writerows(report)


if __name__ == "__main__":
    main()
