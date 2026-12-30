"""Verify or acquire trained VisionGuard AI model weights without committing binaries to Git."""

from __future__ import annotations

import hashlib
import json
from pathlib import Path

MANIFEST_PATH = Path("ml/models/manifest.json")


def sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as fh:
        while chunk := fh.read(1024 * 1024):
            h.update(chunk)
    return h.hexdigest()


def main() -> int:
    if not MANIFEST_PATH.exists():
        print(f"Missing {MANIFEST_PATH}")
        return 1

    manifest = json.loads(MANIFEST_PATH.read_text(encoding="utf-8"))
    active_key = manifest["active_model"]
    entry = manifest["models"][active_key]

    pt_path = Path(entry["pt_path"])
    onnx_path = Path(entry["onnx_path"])
    root_pt = Path("ml/models/best.pt")
    root_onnx = Path("ml/models/best.onnx")

    print(f"Active model: {active_key}")
    for label, p in (("active_pt", pt_path), ("active_onnx", onnx_path), ("root_pt", root_pt), ("root_onnx", root_onnx)):
        if p.exists():
            print(f"  [OK] {label}: {p} ({p.stat().st_size / (1024*1024):.2f} MB, sha256={sha256_file(p)[:16]}...)")
        else:
            print(f"  [MISSING] {label}: {p}")
            print("    -> Run ml/notebooks/visionguard_ppe_training.ipynb on Google Colab T4 GPU and extract models/ into ml/models/")

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
