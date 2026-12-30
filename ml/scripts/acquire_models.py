"""Verify or acquire trained VisionGuard AI model weights without committing binaries to Git."""

from __future__ import annotations

import argparse
import hashlib
import json
import shutil
import urllib.request
import zipfile
from pathlib import Path
from typing import Optional

MANIFEST_PATH = Path("ml/models/manifest.json")


def sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as fh:
        while chunk := fh.read(1024 * 1024):
            h.update(chunk)
    return h.hexdigest().lower()


def _verify_file(path: Path, expected_sha: Optional[str]) -> tuple[bool, str]:
    if not path.exists():
        return False, "missing"
    actual = sha256_file(path)
    if expected_sha and actual != expected_sha.lower():
        return False, f"checksum_mismatch (got {actual[:16]}..., expected {expected_sha[:16]}...)"
    return True, actual


def main(argv: Optional[list[str]] = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--source-zip",
        type=str,
        default=None,
        help="Optional local path or HTTPS URL to a model weights archive (.zip) to extract into ml/models/",
    )
    parser.add_argument(
        "--source-dir",
        type=Path,
        default=None,
        help="Optional local directory containing v1_yolo11n_25ep/, v2_yolo11n_60ep/, v3_yolo11s_40ep/",
    )
    args = parser.parse_args(argv)

    if not MANIFEST_PATH.exists():
        print(f"Missing {MANIFEST_PATH}")
        return 1

    if args.source_zip:
        models_dir = Path("ml/models")
        models_dir.mkdir(parents=True, exist_ok=True)
        if args.source_zip.startswith(("http://", "https://")):
            tmp_zip = models_dir / "_download_models.zip"
            print(f"Downloading model archive from {args.source_zip}...")
            urllib.request.urlretrieve(args.source_zip, tmp_zip)
            with zipfile.ZipFile(tmp_zip, "r") as zf:
                zf.extractall(models_dir)
            tmp_zip.unlink(missing_ok=True)
        else:
            with zipfile.ZipFile(args.source_zip, "r") as zf:
                zf.extractall(models_dir)

    if args.source_dir and args.source_dir.exists():
        for sub in ("v1_yolo11n_25ep", "v2_yolo11n_60ep", "v3_yolo11s_40ep"):
            src = args.source_dir / sub
            if src.exists():
                dst = Path("ml/models") / sub
                dst.mkdir(parents=True, exist_ok=True)
                for f in ("best.pt", "best.onnx"):
                    if (src / f).exists():
                        shutil.copy2(src / f, dst / f)

    manifest = json.loads(MANIFEST_PATH.read_text(encoding="utf-8"))
    active_key = manifest["active_model"]
    active_entry = manifest["models"][active_key]

    # Ensure root best.pt / best.onnx mirror active model
    root_pt = Path("ml/models/best.pt")
    root_onnx = Path("ml/models/best.onnx")
    if not root_pt.exists() and Path(active_entry["pt_path"]).exists():
        shutil.copy2(active_entry["pt_path"], root_pt)
    if not root_onnx.exists() and Path(active_entry["onnx_path"]).exists():
        shutil.copy2(active_entry["onnx_path"], root_onnx)

    print(f"Active model: {active_key}")
    all_ok = True
    for model_id, entry in manifest["models"].items():
        for key, sha_key in (("pt_path", "pt_sha256"), ("onnx_path", "onnx_sha256")):
            p = Path(entry[key])
            expected = entry.get(sha_key)
            ok, info = _verify_file(p, expected)
            status = "OK" if ok else "FAIL"
            if not ok and model_id == active_key:
                all_ok = False
            size_mb = f"{p.stat().st_size / (1024*1024):.2f} MB" if p.exists() else "0.00 MB"
            print(f"  [{status}] {model_id} {key}: {p} ({size_mb}, sha256={info[:16]}...)")

    for label, p, sha_key in (("root_pt", root_pt, "pt_sha256"), ("root_onnx", root_onnx, "onnx_sha256")):
        ok, info = _verify_file(p, active_entry.get(sha_key))
        if not ok:
            all_ok = False
        print(f"  [{'OK' if ok else 'FAIL'}] {label}: {p} (sha256={info[:16]}...)")

    if not all_ok:
        print(
            "\nActive model weights missing or invalid. Run ml/notebooks/visionguard_phase6_experiments.ipynb "
            "on Google Colab T4 GPU or pass --source-zip / --source-dir."
        )
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
