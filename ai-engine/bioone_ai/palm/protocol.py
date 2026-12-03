"""Tongji palmprint evaluation protocol: dataset validation, HOG cache and the session/identity split.

Layout (from `palm.run --prepare`): manifest.csv rows = image_path, subject_id (P001..P600), hand_side, session_id.
Each palm identity has 10 images in session1 and 10 in session2 (taken on different days).

Split rules
  * Session 1 = gallery / enrollment / training data. Session 2 = probes. No random image split.
  * Identities: 250 persons (500 palms) calibrate thresholds; 50 persons (100 palms) are the final test.
    A person's two palms always sit in the same split.
  * ASSUMPTION (not verifiable from the ROI archive): palm ids 2k-1 and 2k are the two hands of person k.
    If that is wrong the person grouping is wrong, but palm-level separation still holds.
"""
import csv
import hashlib
import json
from collections import Counter, defaultdict
from dataclasses import dataclass
from pathlib import Path

import numpy as np
from PIL import Image

from ..paths import DATASETS, RESULTS
from .data import IMAGE_SIZE, IMAGES_PER_PALM, SESSIONS
from .hog import hog, normalize_lighting

PALM_DIR = DATASETS / "palm"
MANIFEST = PALM_DIR / "manifest.csv"
HOG_CACHE = PALM_DIR / f"hog_v2_{IMAGE_SIZE}.npz"  # v2 = with lighting normalisation
OUT = RESULTS / "palm"
SEED = 42
FINAL_PERSONS = 50


@dataclass
class PalmVectors:
    vectors: np.ndarray  # (N, D) float32, L2-normalised HOG
    palm: np.ndarray  # (N,) palm id 1..600
    session: np.ndarray  # (N,) 1 or 2
    index: np.ndarray  # (N,) image number inside its session group, 1..10
    paths: list


def read_manifest(manifest: Path = MANIFEST) -> list[dict]:
    with manifest.open(newline="", encoding="utf-8-sig") as file:
        return list(csv.DictReader(file))


def validate(manifest: Path = MANIFEST) -> dict:
    """Counts, missing files, empty fields and exact-duplicate images. Raises on structural problems."""
    rows = read_manifest(manifest)
    problems, per_palm, hashes = [], defaultdict(Counter), defaultdict(list)
    for line, row in enumerate(rows, start=2):
        if not row["subject_id"].strip() or not row["session_id"].strip() or not row["image_path"].strip():
            problems.append(f"line {line}: empty field")
            continue
        path = manifest.parent / row["image_path"].strip()
        if not path.is_file():
            problems.append(f"line {line}: missing file {path}")
            continue
        per_palm[row["subject_id"].strip()][row["session_id"].strip()] += 1
        hashes[hashlib.sha256(path.read_bytes()).hexdigest()].append((row["subject_id"], row["session_id"]))
    wrong = {p: dict(c) for p, c in per_palm.items()
             if any(c.get(s, 0) != IMAGES_PER_PALM for s in SESSIONS)}
    duplicates = [v for v in hashes.values() if len(v) > 1]
    cross_palm = [v for v in duplicates if len({p for p, _ in v}) > 1]
    stats = {
        "images": len(rows), "palm_identities": len(per_palm), "persons_assumed": len(per_palm) // 2,
        "sessions": {s: sum(c.get(s, 0) for c in per_palm.values()) for s in SESSIONS},
        "images_per_palm_per_session": IMAGES_PER_PALM,
        "palms_with_wrong_counts": wrong, "exact_duplicate_groups": len(duplicates),
        "duplicate_groups_across_palms": len(cross_palm), "problems": problems,
        "hand_side_known": False,
        "note": "hand_side is unknown in the ROI archive; person = (palm_id - 1) // 2 + 1 is an assumption.",
    }
    OUT.mkdir(parents=True, exist_ok=True)
    (OUT / "dataset_stats.json").write_text(json.dumps(stats, indent=2))
    if problems or wrong or cross_palm:
        raise ValueError(f"Dataset validation failed, see {OUT / 'dataset_stats.json'}")
    return stats


def load_vectors(manifest: Path = MANIFEST, rebuild: bool = False) -> PalmVectors:
    """HOG vectors for all images, in manifest order. Cached because extraction takes a minute."""
    rows = read_manifest(manifest)
    palm = np.array([int(r["subject_id"][1:]) for r in rows])
    session = np.array([int(r["session_id"][-1]) for r in rows])
    index = np.array([(int(Path(r["image_path"]).stem) - 1) % IMAGES_PER_PALM + 1 for r in rows])
    paths = [r["image_path"] for r in rows]
    if HOG_CACHE.is_file() and not rebuild:
        cached = np.load(HOG_CACHE)
        if len(cached["vectors"]) == len(rows):
            return PalmVectors(cached["vectors"], palm, session, index, paths)
    vectors = []
    for row in rows:
        with Image.open(manifest.parent / row["image_path"]) as original:
            image = np.asarray(original.convert("L").resize((IMAGE_SIZE, IMAGE_SIZE), Image.Resampling.BILINEAR))
        vector = hog(normalize_lighting(image))
        vectors.append(vector / np.linalg.norm(vector))  # L2 normalisation: the cosine engine needs unit vectors
    vectors = np.stack(vectors).astype(np.float32)
    np.savez(HOG_CACHE, vectors=vectors)
    return PalmVectors(vectors, palm, session, index, paths)


def person_of(palm_id: int) -> int:
    return (palm_id - 1) // 2 + 1


def make_split(palms: list[int], seed: int = SEED) -> dict:
    """250 calibration persons / 50 final persons; both palms of a person stay together. Fixed seed."""
    persons = sorted({person_of(p) for p in palms})
    rng = np.random.default_rng(seed)
    shuffled = [int(p) for p in rng.permutation(persons)]
    final_persons = sorted(shuffled[:FINAL_PERSONS])
    calibration_persons = sorted(shuffled[FINAL_PERSONS:])
    palms_of = lambda ps: sorted(p for p in palms if person_of(p) in set(ps))  # noqa: E731
    split = {"seed": seed, "calibration_persons": calibration_persons, "final_persons": final_persons,
             "calibration_palms": palms_of(calibration_persons), "final_palms": palms_of(final_persons)}
    assert not set(split["calibration_palms"]) & set(split["final_palms"])
    return split


def check_no_leakage(split: dict, data: PalmVectors) -> dict:
    """Explicit leakage assertions: identities disjoint, gallery and probe sessions disjoint."""
    cal, fin = set(split["calibration_palms"]), set(split["final_palms"])
    assert not cal & fin, "calibration and final palms overlap"
    assert not {person_of(p) for p in cal} & {person_of(p) for p in fin}, "a person spans both splits"
    gallery = set(np.flatnonzero(data.session == 1))
    probe = set(np.flatnonzero(data.session == 2))
    assert not gallery & probe
    return {"calibration_palms": len(cal), "final_palms": len(fin),
            "gallery_images": len(gallery), "probe_images": len(probe), "overlap": 0}


def write_split(split: dict) -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    (OUT / "split.json").write_text(json.dumps(split, indent=1))
