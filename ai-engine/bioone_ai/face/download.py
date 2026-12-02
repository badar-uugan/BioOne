"""Download LFW (Labeled Faces in the Wild) pairs into datasets/face/ via scikit-learn.

LFW is a public research benchmark (http://vis-www.cs.umass.edu/lfw/). Check its terms before any use beyond research.
Usage: uv run python -m bioone_ai.face.download
"""
from sklearn.datasets import fetch_lfw_pairs

from ..paths import DATASETS

FACE_DIR = DATASETS / "face"


def main() -> None:
    FACE_DIR.mkdir(parents=True, exist_ok=True)
    # Original (non-funneled) 250x250 colour images; official 10-fold pair protocol.
    data = fetch_lfw_pairs(data_home=str(FACE_DIR), subset="10_folds", color=True,
                           resize=1.0, funneled=False, download_if_missing=True)
    print("pairs:", data.pairs.shape, "labels:", data.target.shape, "genuine:", int(data.target.sum()))


if __name__ == "__main__":
    main()
