"""Repository paths shared by training and evaluation scripts."""
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[2]
DATASETS = REPO_ROOT / "datasets"
CHECKPOINTS = REPO_ROOT / "ai-engine" / "checkpoints"
RESULTS = REPO_ROOT / "research" / "results"
