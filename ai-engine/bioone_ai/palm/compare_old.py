"""Fair comparison of the previous palm models (HOG + pairwise LR, Siamese CNN) with HOG + cosine.

    uv run python -m bioone_ai.palm.compare_old

The old checkpoints were trained on the `train` palms of the old split (data.load_palm_data, seed 42, 60% of palms).
To avoid leakage this script scores everything on that split's `test` palms only (never seen in training), and picks
every threshold on its `validation` palms (FAR 0.1% on impostor pairs). HOG + cosine has no training at all.
Genuine pairs: same palm, session 1 vs session 2. Impostor pairs: different palms, session 1 vs session 2.
Writes research/results/palm/old_vs_new.json.
"""
import json
from time import perf_counter

import joblib
import numpy as np
import torch

from ..common.biometrics import eer, far_at, frr_at, latency_stats, threshold_at_far
from ..paths import CHECKPOINTS, RESULTS
from .data import load_palm_data
from .hog import hog
from .models import PalmEncoder
from .protocol import MANIFEST

SEED, TARGET_FAR, N_IMPOSTOR = 42, 0.001, 150_000


def unit(x):
    return x / np.maximum(np.linalg.norm(x, axis=-1, keepdims=True), 1e-12)


def pairs_for(members, data, rng):
    by_session = {m: {1: [], 2: []} for m in members}
    for m in members:
        for index, session in data.rows_by_person[m]:
            by_session[m][int(session[-1])].append(index)
    genuine = [(a, b) for m in members for a in by_session[m][1] for b in by_session[m][2]]
    impostor = set()
    members = list(members)
    while len(impostor) < N_IMPOSTOR:
        i, j = rng.choice(len(members), 2, replace=False)
        impostor.add((int(rng.choice(by_session[members[i]][1])), int(rng.choice(by_session[members[j]][2]))))
    return np.array(genuine), np.array(sorted(impostor)), by_session


def main():
    data = load_palm_data(MANIFEST, SEED)
    rng = np.random.default_rng(SEED)
    val, test = list(data.splits["validation"]), list(data.splits["test"])
    train = set(data.splits["train"])
    assert not train & set(test) and not train & set(val)
    images = data.images
    hog_checkpoint = joblib.load(CHECKPOINTS / "palm_hog.joblib")
    cnn_checkpoint = torch.load(CHECKPOINTS / "palm_siamese.pt", map_location="cpu", weights_only=True)
    logistic = hog_checkpoint["model"]
    encoder = PalmEncoder()
    encoder.load_state_dict(cnn_checkpoint["state_dict"])
    encoder.eval()
    hogs = np.stack([hog(i) for i in images]).astype(np.float32)
    with torch.inference_mode():
        cnn = torch.cat([encoder(torch.from_numpy(images[i:i + 256]).unsqueeze(1).float() / 255)
                         for i in range(0, len(images), 256)]).numpy()
    hogs_unit = unit(hogs)

    def lr_pair(a, b):
        out = np.empty(len(a))
        for s in range(0, len(a), 5000):
            out[s:s + 5000] = logistic.predict_proba(np.abs(hogs[a[s:s + 5000]] - hogs[b[s:s + 5000]]))[:, 1]
        return out

    scorers = {
        "HOG + cosine (new, no training)": lambda p: np.sum(hogs_unit[p[:, 0]] * hogs_unit[p[:, 1]], axis=1),
        "HOG + pairwise LR (old)": lambda p: lr_pair(p[:, 0], p[:, 1]),
        "Siamese CNN (old)": lambda p: np.sum(cnn[p[:, 0]] * cnn[p[:, 1]], axis=1),
    }
    vg, vi, _ = pairs_for(val, data, rng)
    tg, ti, by_test = pairs_for(test, data, rng)
    report = {"split": {"train_palms": len(train), "validation_palms": len(val), "test_palms": len(test)},
              "protocol": "thresholds at FAR 0.1% on validation palms; metrics on unseen test palms",
              "genuine_pairs_test": len(tg), "impostor_pairs_test": len(ti), "methods": {}}
    # 1:N: gallery = mean session-1 template of each test palm, probes = every session-2 image
    probes = [(i, k) for k, m in enumerate(test) for i in by_test[m][2]]
    probe_idx, truth = np.array([p[0] for p in probes]), np.array([p[1] for p in probes])
    spaces = {"HOG + cosine (new, no training)": hogs_unit, "Siamese CNN (old)": cnn}
    for name, scorer in scorers.items():
        threshold = threshold_at_far(scorer(vi), TARGET_FAR)
        genuine, impostor = scorer(tg), scorer(ti)
        equal, _ = eer(genuine, impostor)
        entry = {"threshold_from_validation": float(threshold), "far": far_at(impostor, threshold),
                 "frr": frr_at(genuine, threshold), "eer": equal}
        if name in spaces:
            vectors = spaces[name]
            gallery = unit(np.stack([vectors[by_test[m][1]].mean(axis=0) for m in test]))
            entry["rank1"] = float((np.argmax(vectors[probe_idx] @ gallery.T, axis=1) == truth).mean())
        else:
            gallery = np.stack([hogs[by_test[m][1]].mean(axis=0) for m in test])
            sub = np.arange(0, len(probe_idx), 5)  # LR is slow: every 5th probe
            hits = 0
            for s in sub:
                row = logistic.predict_proba(np.abs(hogs[probe_idx[s]] - gallery))[:, 1]
                hits += int(np.argmax(row) == truth[s])
            entry["rank1"] = hits / len(sub)
            entry["rank1_note"] = "every 5th probe; mean raw-HOG template as the enrolled vector"
        report["methods"][name] = entry
    # per-probe latency (embedding/feature + one comparison), this machine's CPU
    sample = images[rng.choice(len(images), 200, replace=False)]
    lat = {"HOG feature": [], "CNN embedding": []}
    for roi in sample:
        s = perf_counter(); hog(roi); lat["HOG feature"].append((perf_counter() - s) * 1000)
        s = perf_counter()
        with torch.inference_mode():
            encoder(torch.from_numpy(roi)[None, None].float() / 255)
        lat["CNN embedding"].append((perf_counter() - s) * 1000)
    report["latency_ms"] = {k: latency_stats(v) for k, v in lat.items()}
    (RESULTS / "palm" / "old_vs_new.json").write_text(json.dumps(report, indent=2, default=float))
    print(json.dumps(report, indent=2, default=float))


if __name__ == "__main__":
    main()
