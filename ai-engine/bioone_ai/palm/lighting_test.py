"""Does a preprocessing step make HOG + cosine more robust to lighting changes?

    uv run python -m bioone_ai.palm.lighting_test

Gallery = clean session-1 ROIs. Probes = session-2 ROIs with a SIMULATED lighting change (gain, gamma, side shading,
low light + noise). Simulation is only a proxy for webcam lighting; it cannot test hand tilt. Uses the calibration
palms only (the 100 final palms stay untouched). Writes research/results/palm/lighting_test.json.
"""
import json

import cv2
import numpy as np
from PIL import Image

from .hog import IMAGE_SIZE, hog_unit
from .protocol import MANIFEST, make_split, read_manifest, validate

SEED = 42


def load(split_palms):
    rows = [r for r in read_manifest() if int(r["subject_id"][1:]) in split_palms]
    images, palm, session = [], [], []
    for r in rows:
        with Image.open(MANIFEST.parent / r["image_path"]) as im:
            images.append(np.asarray(im.convert("L").resize((IMAGE_SIZE, IMAGE_SIZE), Image.Resampling.BILINEAR)))
        palm.append(int(r["subject_id"][1:])); session.append(int(r["session_id"][-1]))
    return np.stack(images), np.array(palm), np.array(session)


def distort(img, kind, rng):
    x = img.astype(np.float32) / 255
    if kind == "gain 0.6 (darker)": x = x * 0.6
    elif kind == "gain 1.5 (brighter)": x = x * 1.5
    elif kind == "gamma 0.6": x = x ** 0.6
    elif kind == "gamma 1.8": x = x ** 1.8
    elif kind == "side shading": x = x * np.linspace(0.45, 1.3, IMAGE_SIZE)[None, :]
    elif kind == "dim + noise": x = x * 0.5 + rng.normal(0, 0.04, x.shape)
    return (np.clip(x, 0, 1) * 255).astype(np.uint8)


def p_none(i): return i
def p_meanstd(i):
    x = (i.astype(np.float32) - i.mean()) / max(float(i.std()), 1e-6)
    return np.clip(x * 40 + 128, 0, 255).astype(np.uint8)
def p_equalize(i): return cv2.equalizeHist(i)
def p_clahe(i): return cv2.createCLAHE(clipLimit=2.0, tileGridSize=(4, 4)).apply(i)
def p_local(i):  # subtract a heavy blur: removes slow lighting gradients, keeps palm lines
    f = i.astype(np.float32)
    d = f - cv2.GaussianBlur(f, (0, 0), 8)
    d = d / max(float(d.std()), 1e-6)
    return np.clip(d * 40 + 128, 0, 255).astype(np.uint8)


def p_smooth(i): return cv2.GaussianBlur(i, (0, 0), 1.2)
def p_smooth_local(i): return p_local(p_smooth(i))
def p_smooth_clahe(i): return p_clahe(p_smooth(i))


def main():
    validate()
    palms = make_split(sorted(int(r["subject_id"][1:]) for r in read_manifest()))["calibration_palms"]
    images, palm, session = load(set(palms))
    rng = np.random.default_rng(SEED)
    kinds = ["none", "gain 0.6 (darker)", "gain 1.5 (brighter)", "gamma 0.6", "gamma 1.8", "side shading", "dim + noise"]
    variants = {"raw (current)": p_none, "mean/std": p_meanstd, "histogram equalize": p_equalize, "CLAHE": p_clahe, "blur-subtract": p_local,
                "smooth": p_smooth, "smooth+blur-subtract": p_smooth_local, "smooth+CLAHE": p_smooth_clahe}
    ids = sorted(set(palm))
    gal_idx = [np.flatnonzero((palm == p) & (session == 1)) for p in ids]
    probe_idx = np.flatnonzero(session == 2)
    truth = np.array([ids.index(palm[i]) for i in probe_idx])
    sub = np.arange(0, len(probe_idx), 4)  # every 4th probe: keeps it fast
    out = {"palms": len(ids), "probes": int(len(sub)), "note": "simulated lighting; not webcam", "rank1": {}, "mean_genuine_cosine": {}}
    for vname, fn in variants.items():
        gallery = np.stack([np.mean([hog_unit(fn(images[i])) for i in idx], axis=0) for idx in gal_idx])
        gallery /= np.linalg.norm(gallery, axis=1, keepdims=True)
        out["rank1"][vname], out["mean_genuine_cosine"][vname] = {}, {}
        for kind in kinds:
            probes = np.stack([hog_unit(fn(distort(images[probe_idx[s]], kind, rng) if kind != "none" else images[probe_idx[s]])) for s in sub])
            sims = probes @ gallery.T
            out["rank1"][vname][kind] = float((sims.argmax(1) == truth[sub]).mean())
            out["mean_genuine_cosine"][vname][kind] = float(sims[np.arange(len(sub)), truth[sub]].mean())
    from ..paths import RESULTS
    (RESULTS / "palm" / "lighting_test.json").write_text(json.dumps(out, indent=2))
    print("rank-1 (200 palms, simulated lighting on probes)")
    print(f"{'':22}" + "".join(f"{k[:14]:>16}" for k in kinds))
    for v in variants:
        print(f"{v:22}" + "".join(f"{out['rank1'][v][k]*100:15.1f}%" for k in kinds))
    print("mean genuine cosine")
    for v in variants:
        print(f"{v:22}" + "".join(f"{out['mean_genuine_cosine'][v][k]:16.3f}" for k in kinds))


if __name__ == "__main__":
    main()
