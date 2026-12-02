"""Build ai-engine/demo/palm_demo.html: one self-contained file with the trained palm models.

Run after `python -m bioone_ai.palm.run`:  uv run python -m bioone_ai.palm.export_demo
The output embeds weights and a few Tongji test-palm samples, so it is git-ignored. Do not publish it.
"""
import base64
import json
from pathlib import Path

import joblib
import numpy as np
import torch

from ..paths import CHECKPOINTS, DATASETS
from .data import load_palm_data

DEMO = Path(__file__).resolve().parents[2] / "demo"
SAMPLE_PALMS = 12


def b64(array) -> str:
    return base64.b64encode(np.asarray(array, dtype="<f4").tobytes()).decode()


def main():
    hog_ckpt = joblib.load(CHECKPOINTS / "palm_hog.joblib")
    cnn_ckpt = torch.load(CHECKPOINTS / "palm_siamese.pt", map_location="cpu", weights_only=True)
    state = cnn_ckpt["state_dict"]
    logistic = hog_ckpt["model"]
    models = {
        "hog": {"coef": b64(logistic.coef_[0]), "intercept": float(logistic.intercept_[0]),
                "threshold": float(hog_ckpt["threshold"])},
        "cnn": {"threshold": float(cnn_ckpt["threshold"]),
                **{f"{k}{n}": b64(state[f"layers.{n}.{k2}"].numpy().ravel())
                   for n in (0, 3, 6, 10) for k, k2 in (("w", "weight"), ("b", "bias"))}},
    }

    data = load_palm_data(DATASETS / "palm" / "manifest.csv")
    test_palms = [str(p) for p in sorted(data.splits["test"])][:SAMPLE_PALMS]
    samples = []
    for palm in test_palms:
        by_session = {}
        for index, session in data.rows_by_person[palm]:
            by_session.setdefault(session, []).append(index)
        samples.append({
            "palm": palm,
            "session1": base64.b64encode(data.images[by_session["session1"][0]].tobytes()).decode(),
            "session2": [base64.b64encode(data.images[i].tobytes()).decode() for i in by_session["session2"][:2]],
        })

    template = (DEMO / "palm_demo.template.html").read_text()
    html = (template
            .replace("/*ENGINE*/", (DEMO / "palm_engine.js").read_text())
            .replace("/*MODELS*/", json.dumps(models))
            .replace("/*SAMPLES*/", json.dumps(samples)))
    out = DEMO / "palm_demo.html"
    out.write_text(html)
    (DEMO / "parity.json").write_text(json.dumps({"models": models, "samples": samples}))
    print(f"wrote {out} ({out.stat().st_size // 1024} KB), {len(samples)} test palms")


if __name__ == "__main__":
    main()
