"""Tongji palmprint ROI loading, manifest creation and identity-disjoint pair sampling."""
import csv
import hashlib
from collections import defaultdict
from dataclasses import dataclass
from itertools import combinations
from pathlib import Path

import numpy as np
from PIL import Image

IMAGE_SIZE = 96
SESSIONS = ("session1", "session2")
IMAGES_PER_SESSION = 6000
IMAGES_PER_PALM = 10


def build_manifest(roi_dir: Path, manifest: Path) -> None:
    """Write manifest.csv for ROI images laid out as roi_dir/session{1,2}/00001.bmp ... 06000.bmp.

    Palm id = (index - 1) // 10 + 1. hand_side is unknown: left/right labels are not verified.
    """
    manifest.parent.mkdir(parents=True, exist_ok=True)
    with manifest.open("w", newline="") as file:
        writer = csv.writer(file)
        writer.writerow(["image_path", "subject_id", "hand_side", "session_id"])
        for session in SESSIONS:
            images = sorted((roi_dir / session).glob("*.bmp"))
            if [int(p.stem) for p in images] != list(range(1, IMAGES_PER_SESSION + 1)):
                raise ValueError(f"Unexpected image names or missing images in {roi_dir / session}")
            for path in images:
                palm_id = (int(path.stem) - 1) // IMAGES_PER_PALM + 1
                writer.writerow([path.relative_to(manifest.parent), f"P{palm_id:03d}", "unknown", session])


@dataclass
class PalmData:
    images: np.ndarray  # (N, H, W) uint8 grayscale
    rows_by_person: dict  # person -> [(image_index, session)]
    positives: dict  # person -> cross-session positive pairs
    people: list
    pair_sets: dict  # split -> (pairs, labels)
    splits: dict  # split -> palm ids


def load_images(manifest: Path):
    rows_by_person = defaultdict(list)
    seen = {}
    images = []
    with manifest.open(newline="", encoding="utf-8-sig") as source:
        reader = csv.DictReader(source)
        for line, row in enumerate(reader, start=2):
            person = row["subject_id"].strip()
            session = row["session_id"].strip()
            if not person or not row["image_path"].strip() or not session:
                raise ValueError(f"Manifest line {line} has an empty field.")
            with Image.open(manifest.parent / row["image_path"].strip()) as original:
                image = np.asarray(original.convert("L").resize((IMAGE_SIZE, IMAGE_SIZE), Image.Resampling.BILINEAR))
            digest = hashlib.sha256(image.tobytes()).digest()
            if digest in seen:
                if seen[digest] != person:
                    raise ValueError(f"Identical image labelled for two palms (line {line}).")
                continue
            seen[digest] = person
            rows_by_person[person].append((len(images), session))
            images.append(image)
    return np.stack(images), rows_by_person


def make_pairs(members, rows_by_person, positive_by_person, rng):
    """Genuine pairs come from different sessions; impostor pairs from different palms and sessions."""
    positives, negatives = [], set()
    for person in members:
        candidates = positive_by_person[person]
        sampled = rng.choice(len(candidates), size=min(8, len(candidates)), replace=False)
        positives.extend(candidates[i] for i in sampled)
    while len(negatives) < len(positives):
        a, b = rng.choice(members, size=2, replace=False)
        index_a, session_a = rows_by_person[a][rng.integers(len(rows_by_person[a]))]
        index_b, session_b = rows_by_person[b][rng.integers(len(rows_by_person[b]))]
        if session_a != session_b:
            negatives.add(tuple(sorted((index_a, index_b))))
    negatives = sorted(negatives)
    count = min(len(negatives), len(positives))
    pairs = np.array(
        [positives[i] for i in rng.choice(len(positives), count, replace=False)]
        + [negatives[i] for i in rng.choice(len(negatives), count, replace=False)]
    )
    labels = np.repeat([1, 0], count)
    order = rng.permutation(len(labels))
    return pairs[order], labels[order]


def load_palm_data(manifest: Path, seed: int = 42) -> PalmData:
    images, rows_by_person = load_images(manifest)
    positive_by_person = {
        person: [(a, b) for (a, sa), (b, sb) in combinations(rows, 2) if sa != sb]
        for person, rows in rows_by_person.items()
    }
    people = sorted(p for p, pairs in positive_by_person.items() if pairs)
    if len(people) < 12:
        raise ValueError(f"Only {len(people)} palms can form pairs; need at least 12.")
    rng = np.random.default_rng(seed)
    shuffled = rng.permutation(people)
    holdout = max(2, round(len(shuffled) * 0.2))
    splits = {
        "train": shuffled[2 * holdout:],
        "validation": shuffled[:holdout],
        "test": shuffled[holdout:2 * holdout],
    }
    pair_sets = {
        name: make_pairs(members, rows_by_person, positive_by_person, rng)
        for name, members in splits.items()
    }
    return PalmData(images, rows_by_person, positive_by_person, people, pair_sets, splits)
