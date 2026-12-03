"""Palm evaluation: HOG + cosine (B1Pay engine) vs pairwise LR vs closed-set 600-class LR.

    uv run python -m bioone_ai.palm.evaluate            # full run, writes research/results/palm/*

Protocol (see protocol.py): session 1 = gallery/training, session 2 = probes; 500 palms calibrate every threshold,
100 unseen palms (50 persons) are the final test and are only scored with thresholds fixed on calibration.
Nothing here is invented: every number in the output files is computed from the Tongji ROI images.
"""
import argparse
import json
import warnings
from time import perf_counter

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt  # noqa: E402
import numpy as np  # noqa: E402
from sklearn.linear_model import LogisticRegression  # noqa: E402
from sklearn.metrics import confusion_matrix, precision_recall_fscore_support  # noqa: E402
from sklearn.preprocessing import StandardScaler  # noqa: E402

from ..common.biometrics import eer, far_at, frr_at, latency_stats, sweep, threshold_at_far, wilson  # noqa: E402
from .data import IMAGE_SIZE  # noqa: E402
from .hog import hog, normalize_lighting  # noqa: E402
from .protocol import (OUT, SEED, check_no_leakage, load_vectors, make_split, person_of,  # noqa: E402
                       validate, write_split)

TARGET_FAR = 0.001  # B1Pay: accepting the wrong person is far worse than asking again
warnings.filterwarnings("ignore", category=UserWarning)


# ---- data ---------------------------------------------------------------------------------------

def gather(data, palms):
    """Gallery (n, 10, D) from session 1 and probes (n*10, D) from session 2, in `palms` order."""
    dim = data.vectors.shape[1]
    gallery = np.empty((len(palms), 10, dim), np.float32)
    probes = np.empty((len(palms), 10, dim), np.float32)
    for i, palm in enumerate(palms):
        for session, target in ((1, gallery), (2, probes)):
            idx = np.flatnonzero((data.palm == palm) & (data.session == session))
            target[i] = data.vectors[idx[np.argsort(data.index[idx])]]
    return gallery, probes.reshape(-1, dim), np.repeat(np.arange(len(palms)), 10)


def normalise(x):
    return x / np.linalg.norm(x, axis=-1, keepdims=True)


# ---- scorers: (probes (m, D), gallery (n, 10, D)) -> score matrix (m, n) -------------------------

def cosine_mean(probes, gallery):
    return probes @ normalise(gallery.mean(axis=1)).T  # one averaged template per palm


def cosine_max(probes, gallery):
    n, k, dim = gallery.shape
    return (probes @ gallery.reshape(-1, dim).T).reshape(len(probes), n, k).max(axis=2)  # best of the 10 enrolled vectors


def pairwise_scorer(model):
    w, b = model.coef_[0].astype(np.float32), float(model.intercept_[0])

    def score(probes, gallery, chunk=16):
        templates = normalise(gallery.mean(axis=1))
        out = np.empty((len(probes), len(templates)), np.float32)
        for s in range(0, len(probes), chunk):
            diff = np.abs(probes[s:s + chunk, None, :] - templates[None])
            out[s:s + chunk] = (diff.reshape(-1, diff.shape[-1]) @ w + b).reshape(diff.shape[0], -1)
        return out  # logit of "same palm"; monotonic in probability, so thresholds behave the same
    return score


def train_pairwise(data, palms, c, rng):
    """Genuine pairs: two session-1 images of one palm. Impostor pairs: session-1 images of different palms."""
    gallery, _, _ = gather(data, palms)
    genuine = []
    for i in range(len(palms)):
        for _ in range(20):
            a, b = rng.choice(10, 2, replace=False)
            genuine.append(np.abs(gallery[i, a] - gallery[i, b]))
    impostor = []
    for _ in range(len(genuine)):
        i, j = rng.choice(len(palms), 2, replace=False)
        impostor.append(np.abs(gallery[i, rng.integers(10)] - gallery[j, rng.integers(10)]))
    x = np.stack(genuine + impostor)
    y = np.r_[np.ones(len(genuine)), np.zeros(len(impostor))]
    start = perf_counter()
    model = LogisticRegression(C=c, max_iter=500, random_state=SEED).fit(x, y)
    return model, perf_counter() - start


# ---- verification + identification metrics from a score matrix ---------------------------------

def split_scores(matrix, labels):
    rows = np.arange(len(labels))
    genuine = matrix[rows, labels]
    masked = matrix.copy()
    masked[rows, labels] = -np.inf
    impostor = masked[np.isfinite(masked)]
    return genuine, impostor, masked.max(axis=1)  # masked.max = best score of an unenrolled probe (gallery minus itself)


def evaluate_split(matrix, labels, thresholds=None):
    genuine, impostor, unknown_top = split_scores(matrix, labels)
    top = matrix.argmax(axis=1)
    top_score = matrix.max(axis=1)
    equal, equal_threshold = eer(genuine, impostor)
    t = thresholds or {"verify": threshold_at_far(impostor, TARGET_FAR), "identify": threshold_at_far(unknown_top, TARGET_FAR)}
    accepted_imp = int((impostor >= t["verify"]).sum())
    rejected_gen = int((genuine < t["verify"]).sum())
    fn = int(((top != labels) | (top_score < t["identify"])).sum())
    fp = int((unknown_top >= t["identify"]).sum())
    return {
        "genuine_pairs": len(genuine), "impostor_pairs": len(impostor), "gallery_palms": matrix.shape[1],
        "thresholds": t,
        "far": far_at(impostor, t["verify"]), "far_ci95": wilson(accepted_imp, len(impostor)),
        "frr": frr_at(genuine, t["verify"]), "frr_ci95": wilson(rejected_gen, len(genuine)),
        "tar": 1 - frr_at(genuine, t["verify"]),
        "eer": equal, "eer_threshold": equal_threshold,
        "rank1_accuracy": float((top == labels).mean()),
        "fnir": fn / len(labels), "fpir": fp / len(labels), "unknown_probes": len(labels),
    }, (genuine, impostor)


def run_method(name, scorer, cal, fin, extra=None):
    cal_matrix = scorer(cal["probes"], cal["gallery"])
    fin_matrix = scorer(fin["probes"], fin["gallery"])
    cal_metrics, _ = evaluate_split(cal_matrix, cal["labels"])
    # Final test: thresholds come from calibration only.
    fin_metrics, scores = evaluate_split(fin_matrix, fin["labels"], cal_metrics["thresholds"])
    final_eer, _ = eer(*scores)
    return {"method": name, "calibration": cal_metrics, "final": {**fin_metrics, "eer_final_posthoc": final_eer},
            **(extra or {})}, scores, (cal_matrix, fin_matrix)


# ---- closed-set LR ------------------------------------------------------------------------------

def classifier_run(data, train_palms, c):
    x = np.concatenate([gather(data, [p])[0][0] for p in train_palms])
    y = np.repeat(np.arange(len(train_palms)), 10)
    scaler = StandardScaler().fit(x)
    start = perf_counter()
    model = LogisticRegression(C=c, max_iter=200, random_state=SEED).fit(scaler.transform(x), y)
    return scaler, model, perf_counter() - start


def classifier_closed_set(data, palms, c):
    scaler, model, seconds = classifier_run(data, palms, c)
    _, probes, labels = gather(data, palms)
    start = perf_counter()
    prob = model.predict_proba(scaler.transform(probes))
    batch = (perf_counter() - start) / len(probes) * 1000
    pred = prob.argmax(axis=1)
    p, r, f, _ = precision_recall_fscore_support(labels, pred, average="macro", zero_division=0)
    matrix = confusion_matrix(labels, pred)
    np.savez_compressed(OUT / "lr600_confusion.npz", matrix=matrix, palms=np.array(palms))
    fig, ax = plt.subplots(figsize=(6, 6))
    ax.imshow(np.log1p(matrix), cmap="Blues")
    ax.set(title=f"Closed-set LR confusion matrix ({len(palms)} palms, log scale)", xlabel="predicted", ylabel="true")
    fig.savefig(OUT / "lr600_confusion.png", dpi=150, bbox_inches="tight")
    plt.close(fig)
    return {"train_palms": len(palms), "train_images": len(palms) * 10, "test_images": len(labels), "C": c,
            "accuracy": float((pred == labels).mean()), "precision_macro": float(p), "recall_macro": float(r),
            "f1_macro": float(f), "training_seconds": seconds, "predict_ms_per_image_batch": batch,
            "iterations": int(model.n_iter_[0])}


def halves(palms):
    """Known / unknown palms for the classifier: half of the persons, both hands together, fixed seed."""
    persons = sorted({person_of(p) for p in palms})
    known = set(int(x) for x in np.random.default_rng(SEED).permutation(persons)[: len(persons) // 2])
    return [p for p in palms if person_of(p) in known], [p for p in palms if person_of(p) not in known]


def select_classifier_c(data, split):
    """C by closed-set accuracy on calibration palms only (session-2 probes of the calibration-known palms)."""
    known, _ = halves(split["calibration_palms"])
    _, probes, labels = gather(data, known)
    best = None
    for c in (0.1, 1.0, 10.0):
        scaler, model, seconds = classifier_run(data, known, c)
        accuracy = float((model.predict(scaler.transform(probes)) == labels).mean())
        print(f"class LR C={c}: calibration accuracy {accuracy:.4f} (train {seconds:.1f}s)")
        if best is None or accuracy > best[0]:
            best = (accuracy, c)
    return best[1]


def classifier_open_set(data, split, c):
    """Why a classifier is the wrong engine for B1Pay: new users need retraining and unknowns need a probability cut-off."""
    cal_known, cal_unknown = halves(split["calibration_palms"])
    fin_known, fin_unknown = halves(split["final_palms"])

    scaler, model, cal_seconds = classifier_run(data, cal_known, c)
    top = lambda palms, sc, m: m.predict_proba(sc.transform(gather(data, palms)[1])).max(axis=1)  # noqa: E731
    threshold = threshold_at_far(top(cal_unknown, scaler, model), TARGET_FAR)

    # A new customer joins: the classifier has to be retrained to know them.
    scaler, model, fin_seconds = classifier_run(data, cal_known + fin_known, c)
    _, probes, labels = gather(data, fin_known)
    classes = {p: i for i, p in enumerate(cal_known + fin_known)}
    prob = model.predict_proba(scaler.transform(probes))
    truth = np.array([classes[fin_known[l]] for l in labels])
    correct = prob.argmax(axis=1) == truth
    accepted = prob.max(axis=1) >= threshold
    unknown = top(fin_unknown, scaler, model)
    return {"calibration_known_palms": len(cal_known), "calibration_unknown_palms": len(cal_unknown),
            "final_known_palms": len(fin_known), "final_unknown_palms": len(fin_unknown), "C": c,
            "probability_threshold_far_0.1pct": threshold,
            "retrain_seconds_when_new_users_join": fin_seconds, "initial_training_seconds": cal_seconds,
            "final_rank1_accuracy": float(correct.mean()), "final_fnir": float((~(correct & accepted)).mean()),
            "final_fpir": float((unknown >= threshold).mean()), "final_unknown_probes": len(unknown),
            "note": "Threshold is on max softmax probability, calibrated on a different set of palms than the final test."}


# ---- latency ------------------------------------------------------------------------------------

def timings(data, pair_model, repeats=200):
    rng = np.random.default_rng(SEED)
    images = []
    from PIL import Image
    for path in rng.choice(data.paths, 60, replace=False):
        from .protocol import PALM_DIR
        with Image.open(PALM_DIR / path) as original:
            images.append(np.asarray(original.convert("L").resize((IMAGE_SIZE, IMAGE_SIZE), Image.Resampling.BILINEAR)))
    hog_ms = []
    for image in images:
        start = perf_counter()
        hog(normalize_lighting(image))
        hog_ms.append((perf_counter() - start) * 1000)
    dim = data.vectors.shape[1]
    probe = normalise(rng.standard_normal(dim).astype(np.float32))
    search = {}
    for n in (50, 100, 300, 600, 1000, 3000, 6000):
        gallery = normalise(rng.standard_normal((n, dim)).astype(np.float32))
        samples = []
        for _ in range(repeats):
            start = perf_counter()
            int((gallery @ probe).argmax())
            samples.append((perf_counter() - start) * 1000)
        search[n] = latency_stats(samples)
    w, b = pair_model.coef_[0].astype(np.float32), float(pair_model.intercept_[0])
    gallery = normalise(rng.standard_normal((600, dim)).astype(np.float32))
    pair_samples = []
    for _ in range(20):
        start = perf_counter()
        int((np.abs(gallery - probe) @ w + b).argmax())
        pair_samples.append((perf_counter() - start) * 1000)
    return {"hog_extraction": latency_stats(hog_ms),
            "cosine_1toN_search_by_gallery_size": search,
            "pairwise_lr_1toN_search_600": latency_stats(pair_samples),
            "note": "Search timings use random unit vectors of the real HOG dimension: they measure compute, not accuracy. "
                    "CPU of the machine that ran this script; excludes image upload, detection and database access."}


# ---- image quality ------------------------------------------------------------------------------

def image_quality(data):
    """Distribution of the backend's capture-quality measures on Tongji ROIs (every 4th image) and the gate's pass rate."""
    from PIL import Image

    from . import infer
    from .protocol import PALM_DIR
    sharp, bright, std, passed = [], [], [], 0
    sample = data.paths[::4]
    for path in sample:
        with Image.open(PALM_DIR / path) as original:
            roi = np.asarray(original.convert("L").resize((IMAGE_SIZE, IMAGE_SIZE), Image.Resampling.BILINEAR))
        sharp.append(infer.sharpness(roi))
        bright.append(float(roi.mean()))
        std.append(float(roi.std()))
        passed += infer.quality(roi)[0]
    pct = lambda v: {f"p{q}": float(np.percentile(v, q)) for q in (0, 1, 5, 50, 95, 99, 100)}  # noqa: E731
    return {"images_checked": len(sample), "quality_gate_pass_rate": passed / len(sample),
            "sharpness_laplacian_var": pct(sharp), "brightness_mean": pct(bright), "contrast_std": pct(std),
            "note": "Tongji ROIs come from a dedicated capture device; webcam ROIs will be blurrier and less uniform."}


# ---- plots --------------------------------------------------------------------------------------

def plots(results, scores):
    fig, axes = plt.subplots(1, 3, figsize=(16, 4.2))
    for name, (genuine, impostor) in scores.items():
        far, frr = sweep(genuine, impostor)[1:]
        axes[0].plot(far, 1 - frr, label=name)
    axes[0].set(xscale="log", xlim=(1e-5, 1), xlabel="FAR", ylabel="TAR (1 - FRR)", title="ROC, final test (100 unseen palms)")
    axes[0].axvline(TARGET_FAR, ls="--", c="grey")
    axes[0].legend()
    g, i = scores["HOG + cosine (mean template)"]
    thresholds, far, frr = sweep(g, i)
    axes[1].plot(thresholds, far, label="FAR")
    axes[1].plot(thresholds, frr, label="FRR")
    axes[1].axvline(results["HOG + cosine (mean template)"]["calibration"]["thresholds"]["verify"], ls="--", c="grey",
                    label="threshold @ FAR 0.1% (calibration)")
    axes[1].set(yscale="symlog", yticks=[0, 1e-3, 1e-2, 1e-1, 1], xlabel="cosine threshold",
                title="FAR / FRR vs threshold, final test")
    axes[1].legend()
    axes[2].hist(i, bins=80, alpha=0.6, density=True, label="impostor")
    axes[2].hist(g, bins=80, alpha=0.6, density=True, label="genuine")
    axes[2].set(xlabel="cosine score", title="Score distributions, final test")
    axes[2].legend()
    fig.savefig(OUT / "evaluation.png", dpi=170, bbox_inches="tight")
    plt.close(fig)
    for key, file in (("far", "far_vs_threshold"), ("frr", "frr_vs_threshold")):
        fig, ax = plt.subplots()
        for name, (genuine, impostor) in scores.items():
            thresholds, far, frr = sweep(genuine, impostor)
            ax.plot((thresholds - thresholds.min()) / (thresholds.max() - thresholds.min()), far if key == "far" else frr, label=name)
        ax.set(xlabel="threshold (min-max scaled per method)", ylabel=key.upper(), title=f"{key.upper()} vs threshold, final test")
        ax.legend()
        fig.savefig(OUT / f"{file}.png", dpi=150, bbox_inches="tight")
        plt.close(fig)


# ---- main ---------------------------------------------------------------------------------------

def main():
    argparse.ArgumentParser().parse_args()
    OUT.mkdir(parents=True, exist_ok=True)
    print("validating dataset ...")
    stats = validate()
    data = load_vectors()
    palms = sorted(set(data.palm.tolist()))
    split = make_split(palms)
    write_split(split)
    leakage = check_no_leakage(split, data)
    print("split ok:", leakage)

    cal = dict(zip(("gallery", "probes", "labels"), gather(data, split["calibration_palms"])))
    fin = dict(zip(("gallery", "probes", "labels"), gather(data, split["final_palms"])))
    rng = np.random.default_rng(SEED)

    results, scores = {}, {}
    for name, scorer in (("HOG + cosine (mean template)", cosine_mean), ("HOG + cosine (max of 10 vectors)", cosine_max)):
        results[name], scores[name], _ = run_method(name, scorer, cal, fin)
        print(name, "final FAR %.4f FRR %.4f" % (results[name]["final"]["far"], results[name]["final"]["frr"]))

    # Pairwise LR: pick C on a thinned calibration set (every 3rd probe), never on the final test.
    thin = {"gallery": cal["gallery"], "probes": cal["probes"][::3], "labels": cal["labels"][::3]}
    best = None
    for c in (1.0, 10.0, 100.0):
        model, seconds = train_pairwise(data, split["calibration_palms"], c, np.random.default_rng(SEED))
        matrix = pairwise_scorer(model)(thin["probes"], thin["gallery"])
        e, _ = eer(*split_scores(matrix, thin["labels"])[:2])
        print(f"pairwise LR C={c}: calibration EER {e:.4f} (train {seconds:.1f}s)")
        if best is None or e < best[0]:
            best = (e, c, model, seconds)
    _, c_pair, pair_model, pair_seconds = best
    name = "HOG + pairwise LR"
    results[name], scores[name], _ = run_method(name, pairwise_scorer(pair_model), cal, fin,
                                                {"C": c_pair, "training_seconds": pair_seconds})
    print(name, "final FAR %.4f FRR %.4f" % (results[name]["final"]["far"], results[name]["final"]["frr"]))

    # Closed-set 600-class LR: C chosen on calibration palms only.
    c_class = select_classifier_c(data, split)
    results["LR 600-class closed-set"] = classifier_closed_set(data, palms, c_class)
    results["LR open-set (unknown rejection, needs retraining)"] = classifier_open_set(data, split, c_class)
    print("LR 600-class:", results["LR 600-class closed-set"])
    print("LR open-set:", results["LR open-set (unknown rejection, needs retraining)"])

    results["image_quality"] = image_quality(data)
    results["latency"] = timings(data, pair_model)
    results["dataset"] = {**{k: v for k, v in stats.items() if k not in ("problems",)}, "leakage_check": leakage,
                          "calibration_palms": len(split["calibration_palms"]), "final_palms": len(split["final_palms"]),
                          "target_far": TARGET_FAR, "seed": SEED, "roi_size": IMAGE_SIZE}
    (OUT / "report.json").write_text(json.dumps(results, indent=2, default=float))
    np.savez_compressed(OUT / "scores_final.npz", **{f"{k}|{part}": v for k, s in scores.items()
                                                      for part, v in zip(("genuine", "impostor"), s)})
    plots({k: results[k] for k in scores}, scores)
    print("written to", OUT)


if __name__ == "__main__":
    main()
