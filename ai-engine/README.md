# ai-engine

Shared palmprint and face recognition code (Python 3.12, managed by `uv`).

## Datasets (not in Git)
- Palm: Tongji palmprint ROI archive (`ROI.rar`, 2 sessions × 6000 bmp, 10 images per palm). Extract so that
  `datasets/palm/tongji_roi/session1/*.bmp` and `.../session2/*.bmp` exist:
  `mkdir -p datasets/palm/tongji_roi && bsdtar -xf ROI.rar -C datasets/palm/tongji_roi`
- Face: public dataset (LFW first). Downloaded into `datasets/face/` by a script in `bioone_ai/face/`. Check licence before use.
- Check each dataset's licence/terms before use. Never commit images, embeddings or weights.

## Palm: train and compare two models
```bash
cd ai-engine
uv sync
uv run python -m bioone_ai.palm.run --prepare   # builds datasets/palm/manifest.csv
uv run python -m bioone_ai.palm.run             # HOG+LR vs Siamese CNN
```
Output: `research/results/palm/metrics.csv`, `test_roc.png`; weights in `ai-engine/checkpoints/` (git-ignored).
Protocol: palms split train/validation/test with no overlap; genuine and impostor pairs come from different sessions;
threshold chosen on validation only. `hand_side` is unknown, so left/right hands of one person count as separate palms.
Tongji ROI images are preprocessed from a dedicated device, not webcam frames: results do not transfer to webcams unchecked.

## Face: compare two pretrained models on LFW
```bash
cd ai-engine
uv run python -m bioone_ai.face.download   # LFW via scikit-learn into datasets/face (~680 MB incl. caches)
uv run python -m bioone_ai.face.run        # MTCNN detect/align, ArcFace MobileFaceNet vs FaceNet VGGFace2
```
Output: `research/results/face/metrics.csv`, `test_roc.png`. Weights download to `ai-engine/checkpoints/face/` (git-ignored).
Protocol: official LFW 10-fold pairs; threshold picked on the other 9 folds, applied to the held-out fold.
Limits: both models are pretrained, not trained here. Their training sets (WebFace600K, VGGFace2) may contain LFW identities,
so LFW scores are optimistic; LFW is near saturation and uses web photos, not webcam frames. ArcFace weights: non-commercial research use.
Latency is network inference on one aligned crop (CPU, M4), excluding MTCNN detection and camera.
