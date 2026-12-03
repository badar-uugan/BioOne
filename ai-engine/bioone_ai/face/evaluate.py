"""Face evaluation for YuNet + SFace.

    uv run python -m bioone_ai.face.evaluate                 # LFW 10-fold (run bioone_ai.face.download first)
    uv run python -m bioone_ai.face.evaluate --webcam DIR    # also a consented webcam set (layout below)

LFW: official 10-fold pairs. For each fold the threshold is calibrated on the other 9 folds (FAR <= 0.1%) and applied
to the held-out fold, so no threshold ever sees its own test pairs. LFW is web photos, not webcam frames, so it is a
sanity benchmark and NOT proof of payment-grade accuracy.

Webcam layout (kept outside Git, consented participants only):
    DIR/<person>/session1/*.jpg   enrollment (gallery)
    DIR/<person>/session2/*.jpg   probes, captured at another time / lighting
"""
import argparse
import json
from pathlib import Path
from time import perf_counter

import cv2
import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt  # noqa: E402
import numpy as np  # noqa: E402

from ..common.biometrics import eer, far_at, frr_at, latency_stats, sweep, threshold_at_far, wilson  # noqa: E402
from ..paths import DATASETS, RESULTS  # noqa: E402
from . import infer  # noqa: E402
from .data import load_lfw_pairs  # noqa: E402

TARGET_FAR = 0.001
OUT = RESULTS / "face"
CACHE = DATASETS / "face" / "cache"


def embed_file(path, model):
    """Largest YuNet face of one image -> embedding, or None. No quality gate: a benchmark measures the models."""
    image = infer.shrink(cv2.imread(str(path), cv2.IMREAD_COLOR))
    faces = infer.detect(image, model)
    if len(faces) == 0:
        return None
    return infer.embed(image, faces[0], model)


def lfw(model):
    data = load_lfw_pairs()
    cache = CACHE / "sface_lfw.npz"
    if cache.is_file() and len(np.load(cache)["vectors"]) == len(data.paths):
        stored = np.load(cache)
        vectors, found = stored["vectors"], stored["found"]
    else:
        vectors = np.zeros((len(data.paths), infer.MODEL_FEATURE_DIM), np.float32)
        found = np.zeros(len(data.paths), bool)
        for i, path in enumerate(data.paths):
            vector = embed_file(path, model)
            if vector is not None:
                vectors[i], found[i] = vector, True
        CACHE.mkdir(parents=True, exist_ok=True)
        np.savez(cache, vectors=vectors, found=found)
    a, b = data.pairs[:, 0], data.pairs[:, 1]
    # A pair with an undetected face scores -1: a genuine pair is rejected, an impostor pair is never accepted.
    scores = np.where(found[a] & found[b], np.sum(vectors[a] * vectors[b], axis=1), -1.0)
    labels = data.labels
    rejected = fa = n_imp = n_gen = fr = 0
    for fold in np.unique(data.folds):
        test = data.folds == fold
        threshold = threshold_at_far(scores[~test & (labels == 0)], TARGET_FAR)
        fa += int((scores[test & (labels == 0)] >= threshold).sum())
        n_imp += int((test & (labels == 0)).sum())
        fr += int((scores[test & (labels == 1)] < threshold).sum())
        n_gen += int((test & (labels == 1)).sum())
    genuine, impostor = scores[labels == 1], scores[labels == 0]
    equal, equal_threshold = eer(genuine, impostor)
    all_threshold = threshold_at_far(impostor, TARGET_FAR)
    report = {
        "dataset": "LFW official 10-fold pairs", "pairs": len(labels), "images": len(data.paths),
        "images_without_detection": int((~found).sum()),
        "far_at_target_10fold": fa / n_imp, "far_ci95": wilson(fa, n_imp), "impostor_pairs_tested": n_imp,
        "frr_at_target_10fold": fr / n_gen, "frr_ci95": wilson(fr, n_gen), "genuine_pairs_tested": n_gen,
        "target_far": TARGET_FAR, "eer": equal, "eer_threshold": equal_threshold,
        "threshold_far_0.1pct_all_pairs": all_threshold,
        "caveat": "LFW web photos; 3000 impostor pairs cannot resolve FAR 0.1% (3 pairs). Not a webcam result.",
    }
    return report, (genuine, impostor)


def webcam(model, root: Path, threshold: float):
    persons = sorted(p for p in root.iterdir() if p.is_dir())
    gallery, probes, labels, missed = [], [], [], 0
    for i, person in enumerate(persons):
        for session, bucket in (("session1", None), ("session2", None)):
            vectors = []
            for path in sorted((person / session).glob("*.jpg")):
                v = embed_file(path, model)
                if v is None:
                    missed += 1
                else:
                    vectors.append(v)
            if session == "session1":
                gallery.append(np.mean(vectors, axis=0) if vectors else np.zeros(infer.MODEL_FEATURE_DIM, np.float32))
            else:
                probes += vectors
                labels += [i] * len(vectors)
    gallery = np.stack(gallery)
    gallery /= np.maximum(np.linalg.norm(gallery, axis=1, keepdims=True), 1e-12)
    matrix = np.stack(probes) @ gallery.T
    labels = np.array(labels)
    rows = np.arange(len(labels))
    genuine = matrix[rows, labels]
    matrix[rows, labels] = -np.inf
    impostor = matrix[np.isfinite(matrix)]
    equal, equal_threshold = eer(genuine, impostor)
    return {"persons": len(persons), "probe_images": len(labels), "images_without_detection": missed,
            "genuine_pairs": len(genuine), "impostor_pairs": len(impostor),
            "threshold_from_lfw": threshold, "far_at_lfw_threshold": far_at(impostor, threshold),
            "frr_at_lfw_threshold": frr_at(genuine, threshold), "eer": equal, "eer_threshold": equal_threshold,
            "caveat": "Small consented set: treat as a transfer check, not a calibration or a production claim."}


def latency(model):
    data = load_lfw_pairs()
    paths = [data.paths[i] for i in np.random.default_rng(42).choice(len(data.paths), 80, replace=False)]
    detect_ms, embed_ms = [], []
    for path in paths:
        image = infer.shrink(cv2.resize(cv2.imread(str(path)), (640, 640)))  # webcam-sized frame
        start = perf_counter()
        faces = infer.detect(image, model)
        detect_ms.append((perf_counter() - start) * 1000)
        if len(faces):
            start = perf_counter()
            infer.embed(image, faces[0], model)
            embed_ms.append((perf_counter() - start) * 1000)
    return {"yunet_detect_640": latency_stats(detect_ms), "sface_align_embed": latency_stats(embed_ms),
            "note": "640 px frames upscaled from LFW; CPU of the machine that ran this script."}


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--webcam", type=Path)
    args = parser.parse_args()
    OUT.mkdir(parents=True, exist_ok=True)
    model = infer.load_model()
    report, (genuine, impostor) = lfw(model)
    result = {"model": {"name": infer.MODEL_NAME, "version": model.version, "detector": "YuNet 2023mar",
                        "recognizer": "SFace 2021dec", "feature_dim": infer.MODEL_FEATURE_DIM},
              "lfw": report, "latency": latency(model)}
    if args.webcam:
        result["webcam"] = webcam(model, args.webcam, report["threshold_far_0.1pct_all_pairs"])
    (OUT / "report.json").write_text(json.dumps(result, indent=2, default=float))
    thresholds, far, frr = sweep(genuine, impostor)
    fig, axes = plt.subplots(1, 2, figsize=(11, 4))
    axes[0].plot(far, 1 - frr)
    axes[0].set(xscale="log", xlim=(1e-4, 1), xlabel="FAR", ylabel="TAR", title="ROC, SFace on LFW")
    axes[1].plot(thresholds, far, label="FAR")
    axes[1].plot(thresholds, frr, label="FRR")
    axes[1].set(xlabel="cosine threshold", title="FAR / FRR vs threshold")
    axes[1].legend()
    fig.savefig(OUT / "sface_evaluation.png", dpi=170, bbox_inches="tight")
    print(json.dumps(result, indent=2, default=float))


if __name__ == "__main__":
    main()
