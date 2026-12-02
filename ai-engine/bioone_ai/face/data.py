"""LFW 10-fold pair protocol loader (reads pairs.txt written by bioone_ai.face.download)."""
from dataclasses import dataclass
from pathlib import Path

import numpy as np

from ..paths import DATASETS

LFW_HOME = DATASETS / "face" / "lfw_home"


@dataclass
class LfwPairs:
    paths: list  # unique image paths (absolute)
    pairs: np.ndarray  # (N, 2) indices into paths
    labels: np.ndarray  # (N,) 1 = same person
    folds: np.ndarray  # (N,) fold id 0..9


def _image(name: str, number: int) -> Path:
    return LFW_HOME / "lfw" / name / f"{name}_{number:04d}.jpg"


def load_lfw_pairs(home: Path = LFW_HOME) -> LfwPairs:
    lines = (home / "pairs.txt").read_text().splitlines()
    folds_n, per_kind = map(int, lines[0].split())
    index, paths = {}, []

    def key(path: Path) -> int:
        if path not in index:
            index[path] = len(paths)
            paths.append(path)
        return index[path]

    pairs, labels, folds = [], [], []
    cursor = 1
    for fold in range(folds_n):
        for kind in (1, 0):
            for _ in range(per_kind):
                parts = lines[cursor].split("\t")
                cursor += 1
                if kind:
                    name, a, b = parts
                    first, second = _image(name, int(a)), _image(name, int(b))
                else:
                    name_a, a, name_b, b = parts
                    first, second = _image(name_a, int(a)), _image(name_b, int(b))
                pairs.append((key(first), key(second)))
                labels.append(kind)
                folds.append(fold)
    return LfwPairs(paths, np.array(pairs), np.array(labels), np.array(folds))
