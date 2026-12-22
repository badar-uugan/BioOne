# AI models, evaluation and limits

All numbers below were produced by scripts in this repository (seed 42) and are stored in `research/results/`. Nothing here is estimated by hand. Anything marked GUESS is not calibrated.

## Models

| Modality | Pipeline | Training |
| --- | --- | --- |
| Palm | 96x96 grayscale ROI (cropped in the browser) -> quality gate -> lighting normalisation (Gaussian smoothing, subtract blurred copy) -> HOG (4356-d) -> L2 normalisation -> cosine | none (hand-crafted features); enrollment stores the L2-normalised mean of the enrollment vectors |
| Face | image (long side <= 640 px) -> YuNet box + 5 landmarks -> `alignCrop` -> SFace 128-d -> L2 -> cosine | pretrained OpenCV Zoo ONNX models, not retrained |

Weights for YuNet/SFace live in `ai-engine/checkpoints/face/` (git-ignored; source github.com/opencv/opencv_zoo). The palm engine needs no weights. Missing face weights make the backend answer 503 (fail closed); it never simulates a match.

## Palm evaluation (Tongji ROI, `python -m bioone_ai.palm.evaluate`)

Protocol: session 1 = gallery, session 2 = probes. 300 persons (600 palms) are split by identity into 250 persons / 500 palms for calibration and 50 persons / 100 palms for the final test. Thresholds are chosen on the calibration split only (FAR/FPIR 0.1%), then applied to the final split. Assumption: palm ids 2k-1 and 2k belong to one person (not verifiable from the ROI archive).

| Method (final 100 palms) | FAR | FRR | EER | Rank-1 |
| --- | --- | --- | --- | --- |
| HOG + cosine, mean template, with lighting normalisation (**B1Pay engine**) | 0.093% | 8.9% | 3.7% | 95.3% |
| HOG + cosine, max of 10 vectors | 0.06% | 5.1% | see report.json | see report.json |
| HOG + pairwise LR | 0.17% (above the 0.1% target) | 7.6% | see report.json | see report.json |
| 600-class LR (closed set, C=0.1) | accuracy 96.6%, macro-F1 0.96, trains in 0.7 s | | | |
| Open-set LR (retrains per enrollment) | FPIR 0.2%, FNIR 18.2% | | | 92% |

### Comparison with the previous palm models (`python -m bioone_ai.palm.compare_old`)

The old checkpoints (HOG + pairwise LR, Siamese CNN) were trained on 360 palms of the old split (seed 42). This comparison uses only that split's 120 unseen `test` palms and sets every threshold at FAR 0.1% on its 120 `validation` palms. HOG + cosine needs no training. Genuine pairs 12,000 (session 1 vs 2), impostor pairs 150,000. This is a different split from the 100-palm table above, so the two tables are not directly comparable. Results: `research/results/palm/old_vs_new.json`.

| Method | FAR at threshold | FRR | EER | Rank-1 |
| --- | --- | --- | --- | --- |
| HOG + cosine (current) | 0.081% | 17.3% | 5.4% | 94.2% |
| HOG + pairwise LR (old) | 0.155% | 15.6% | 4.5% | 94.6% (every 5th probe) |
| Siamese CNN (old) | 0.109% | 73.7% | 9.9% | 64.3% |

The CNN generalised poorly to unseen palms. LR is about 1 point better on EER/rank-1 but misses the FAR target and must be retrained per enrollment. Embedding time: HOG about 0.32 ms, CNN about 0.40 ms (CPU of the evaluating machine). Tongji only, not webcam.

Why cosine for B1Pay: nothing is retrained when a customer enrolls, thresholds are explicit, and adding or deleting a person is one vector. LR classifiers need retraining for every new user.

Latency (this machine's CPU): HOG about 0.33 ms; cosine search over 600 palms about 0.03 ms. Quality gate pass rate on Tongji 99.87%.

### Lighting robustness (`python -m bioone_ai.palm.lighting_test`)

Simulated lighting changes on session-2 probes against a clean session-1 gallery (200 calibration palms; simulation is only a proxy for a webcam and cannot test hand tilt). Without normalisation, rank-1 falls from 94.6% to 87.0% under side shading and to about 0% with heavy sensor noise; plain brightness/gamma changes barely matter for HOG. Gaussian smoothing plus subtracting a blurred copy raised clean rank-1 to 96.6%, side shading to 95.6% and noise to about 23%. That variant is now used (model `palm-hog-cosine-v2`; templates from v1 are ignored and users must re-enroll). Strong noise remains a weakness. Details: `research/results/palm/lighting_test.json`.

## Face evaluation (LFW official 10-fold, `python -m bioone_ai.face.evaluate`)

SFace on LFW: EER 5.5%; at FAR 0.1% (threshold calibrated on the other 9 folds each time) FRR 6.7%. YuNet at 640 px about 4.7 ms, SFace about 3.7 ms. The previous ArcFace model measured EER 0.32% on the same benchmark; the switch to YuNet + SFace follows the teacher's feedback and costs accuracy. LFW has only 3000 impostor pairs, so FAR 0.1% is supported by about 3 pairs: weak evidence.

## Thresholds in use

| Constant | Value | Source |
| --- | --- | --- |
| Palm verify | 0.716 | Tongji calibration, FAR 0.1% |
| Palm identify | 0.753 | Tongji calibration, FPIR 0.1% |
| Palm identify margin | 0.02 | GUESS |
| Face verify | 0.342 | LFW, FAR 0.1% |
| Face identify / margin | 0.45 / 0.08 | GUESS |
| Enrollment consistency | palm 0.70, face 0.55 | GUESS (palm: relative to the Tongji impostor tail) |

Override per deployment with `PALM_VERIFY_THRESHOLD`, `PALM_IDENTIFY_THRESHOLD`, `FACE_VERIFY_THRESHOLD`, `FACE_LIVENESS_THRESHOLD` (see `backend/.env.example`).

## Known limitations

- Both thresholds come from public datasets, not from the demo webcam. Palm ROIs from a dedicated Tongji device differ from a laptop camera; real webcam FAR/FRR is **unmeasured**. Collect a consented webcam set (`face.evaluate --webcam DIR`) before claiming accuracy.
- Liveness is basic. Face: every frame passes the pretrained MiniFASNetV2 + V1SE ensemble (Minivision Silent-Face-Anti-Spoofing, Apache-2.0, ONNX from huggingface.co/yakhyo/uniface-weights, `bioone_ai/face/liveness.py`); a real-probability below 0.5 (GUESS, `FACE_LIVENESS_THRESHOLD`, 0 = off) returns 422 `spoof_suspected`, missing weights 503 `liveness_model_unavailable`. Not calibrated on our webcams: false rejects of real people and accepted high-quality replays are both possible (1 of 14 LFW photos already scored as spoof). Palm: no public pretrained RGB palm PAD model exists, so the terminals (`AutoCapture`) ask for a fist and an open hand before taking samples. That runs in the browser only; the server cannot check it, and enrollment (`PalmCapture`) does not ask for it. Neither is spoof-proof.
- RGB palmprint/face are not production-grade payment authentication. This is a demonstration with fictional money.
- Image-quality gates (blur, brightness, face size) are heuristic.
