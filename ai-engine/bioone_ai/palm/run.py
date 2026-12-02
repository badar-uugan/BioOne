"""Train and evaluate both palm models on the same Tongji pairs.

Usage (from ai-engine/):
    uv run python -m bioone_ai.palm.run --prepare   # build manifest from datasets/palm/tongji_roi
    uv run python -m bioone_ai.palm.run             # train + evaluate, write research/results/palm
"""
import argparse
import csv
from time import perf_counter

import joblib
import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt  # noqa: E402
import numpy as np  # noqa: E402
import torch  # noqa: E402
from sklearn.linear_model import LogisticRegression  # noqa: E402
from sklearn.metrics import roc_curve  # noqa: E402
from torch.utils.data import DataLoader, TensorDataset  # noqa: E402

from ..common.metrics import pick_threshold, summarise  # noqa: E402
from ..paths import CHECKPOINTS, DATASETS, RESULTS  # noqa: E402
from .data import IMAGE_SIZE, build_manifest, load_palm_data  # noqa: E402
from .models import PalmEncoder, hog, pick_device  # noqa: E402

PALM_DIR = DATASETS / "palm"
ROI_DIR = PALM_DIR / "tongji_roi"
MANIFEST = PALM_DIR / "manifest.csv"
SEED = 42
EPOCHS = 12


def train_hog(data, hog_vectors):
    pairs, labels = data.pair_sets["train"]
    model = LogisticRegression(max_iter=1000, random_state=SEED)
    model.fit(np.abs(hog_vectors[pairs[:, 0]] - hog_vectors[pairs[:, 1]]), labels)
    return model


def train_cnn(data, device):
    torch.manual_seed(SEED)
    encoder = PalmEncoder().to(device)
    optimizer = torch.optim.Adam(encoder.parameters(), lr=1e-3)
    pixels = torch.from_numpy(data.images).unsqueeze(1)
    pairs, labels = data.pair_sets["train"]
    loader = DataLoader(
        TensorDataset(torch.from_numpy(pairs), torch.from_numpy(labels).float()),
        batch_size=32, shuffle=True, generator=torch.Generator().manual_seed(SEED),
    )
    for epoch in range(EPOCHS):
        encoder.train()
        total = 0.0
        for batch_pairs, batch_labels in loader:
            first = encoder(pixels[batch_pairs[:, 0]].to(device).float() / 255)
            second = encoder(pixels[batch_pairs[:, 1]].to(device).float() / 255)
            distance = (first - second).norm(dim=1)
            batch_labels = batch_labels.to(device)
            loss = (batch_labels * distance.square()
                    + (1 - batch_labels) * (1 - distance).clamp_min(0).square()).mean()
            optimizer.zero_grad()
            loss.backward()
            optimizer.step()
            total += loss.item() * len(batch_labels)
        print(f"epoch {epoch + 1}/{EPOCHS} loss {total / len(labels):.4f}")
    encoder.eval()
    with torch.inference_mode():
        vectors = torch.cat([encoder(b.to(device).float() / 255).cpu() for b in pixels.split(64)]).numpy()
    return encoder, vectors


def latency_ms(query, images, vectors, pairs):
    rng = np.random.default_rng(SEED)
    sample = pairs[rng.choice(len(pairs), size=50, replace=True)]
    for a, b in sample[:5]:
        query(images[a], vectors[b])
    times = []
    for a, b in sample:
        start = perf_counter()
        query(images[a], vectors[b])
        times.append((perf_counter() - start) * 1000)
    return float(np.median(times)), float(np.percentile(times, 95))


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--prepare", action="store_true", help="only build the manifest")
    args = parser.parse_args()
    if args.prepare:
        build_manifest(ROI_DIR, MANIFEST)
        print(f"manifest written: {MANIFEST}")
        return
    if not MANIFEST.is_file():
        raise SystemExit(f"{MANIFEST} missing. Extract ROI.rar to {ROI_DIR} and run with --prepare.")

    data = load_palm_data(MANIFEST, SEED)
    print(f"unique images {len(data.images)}, usable palms {len(data.people)}")
    for name, members in data.splits.items():
        print(name, "palms", len(members), "pairs", len(data.pair_sets[name][1]))

    device = pick_device()
    hog_vectors = np.stack([hog(image) for image in data.images])
    logistic = train_hog(data, hog_vectors)
    encoder, cnn_vectors = train_cnn(data, device)

    def hog_scores(pairs):
        diff = np.abs(hog_vectors[pairs[:, 0]] - hog_vectors[pairs[:, 1]])
        return logistic.predict_proba(diff)[:, 1]

    def cnn_scores(pairs):
        return np.sum(cnn_vectors[pairs[:, 0]] * cnn_vectors[pairs[:, 1]], axis=1)

    @torch.inference_mode()
    def cnn_query(image, enrolled):
        tensor = torch.tensor(image, device=device).reshape(1, 1, IMAGE_SIZE, IMAGE_SIZE).float() / 255
        return float(encoder(tensor).cpu().numpy()[0] @ enrolled)

    def hog_query(image, enrolled):
        return float(logistic.predict_proba(np.abs(hog(image) - enrolled).reshape(1, -1))[0, 1])

    val_pairs, val_labels = data.pair_sets["validation"]
    test_pairs, test_labels = data.pair_sets["test"]
    report = []
    fig, ax = plt.subplots()
    for name, scorer, query, vectors in [
        ("HOG + Logistic Regression", hog_scores, hog_query, hog_vectors),
        ("Siamese CNN", cnn_scores, cnn_query, cnn_vectors),
    ]:
        threshold = pick_threshold(val_labels, scorer(val_pairs))  # validation only
        scores = scorer(test_pairs)
        fpr, tpr, _ = roc_curve(test_labels, scores)
        ax.plot(fpr, tpr, label=name)
        p50, p95 = latency_ms(query, data.images, vectors, test_pairs)
        report.append({
            "model": name, "test_palms": len(data.splits["test"]), "test_pairs": len(test_pairs),
            **summarise(test_labels, scores, threshold),
            "latency_p50_ms": p50, "latency_p95_ms": p95,
        })

    ax.set(xlabel="False match rate", ylabel="True match rate", title="Palmprint verification, test pairs")
    ax.legend()
    out = RESULTS / "palm"
    out.mkdir(parents=True, exist_ok=True)
    fig.savefig(out / "test_roc.png", dpi=180, bbox_inches="tight")
    with (out / "metrics.csv").open("w", newline="") as file:
        writer = csv.DictWriter(file, fieldnames=list(report[0]))
        writer.writeheader()
        writer.writerows(report)
    for row in report:
        print(row)

    CHECKPOINTS.mkdir(parents=True, exist_ok=True)
    joblib.dump({"model": logistic, "threshold": report[0]["threshold"], "roi_size": IMAGE_SIZE},
                CHECKPOINTS / "palm_hog.joblib")
    torch.save({"state_dict": encoder.cpu().state_dict(), "threshold": report[1]["threshold"],
                "roi_size": IMAGE_SIZE, "embedding_size": PalmEncoder.embedding_size},
               CHECKPOINTS / "palm_siamese.pt")


if __name__ == "__main__":
    main()
