"""Verify or acquire trained VisionGuard AI model weights without committing binaries to Git."""

from __future__ import annotations

import argparse
import hashlib
import json
import os
import shutil
import tempfile
import urllib.error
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


def build_hf_resolve_url(repo_id: str, revision: str, filename: str) -> str:
    """Return pinned Hugging Face Hub resolve URL for an artifact."""
    return f"https://huggingface.co/{repo_id}/resolve/{revision}/{filename.lstrip('/')}"


def download_verified_file(
    url: str,
    dest_path: Path,
    expected_sha: Optional[str],
    timeout_seconds: float = 120.0,
) -> tuple[bool, str]:
    """Download URL atomically into a temp file, verify SHA256 before moving to dest_path."""
    dest_path.parent.mkdir(parents=True, exist_ok=True)
    headers = {"User-Agent": "visionguard-acquire-models/1.1"}
    token = os.environ.get("HF_TOKEN")
    if token:
        # Never log or print token values.
        headers["Authorization"] = f"Bearer {token}"

    tmp_fd, tmp_name = tempfile.mkstemp(prefix=".vg_dl_", suffix=".part", dir=str(dest_path.parent))
    tmp_path = Path(tmp_name)
    try:
        os.close(tmp_fd)
        req = urllib.request.Request(url, headers=headers)
        with urllib.request.urlopen(req, timeout=timeout_seconds) as resp, tmp_path.open("wb") as out:
            shutil.copyfileobj(resp, out, length=1024 * 1024)

        actual = sha256_file(tmp_path)
        if expected_sha and actual != expected_sha.lower():
            tmp_path.unlink(missing_ok=True)
            return False, f"checksum_mismatch (got {actual[:16]}..., expected {expected_sha[:16]}...)"

        os.replace(tmp_path, dest_path)
        return True, actual
    except (urllib.error.URLError, OSError, TimeoutError) as exc:
        tmp_path.unlink(missing_ok=True)
        return False, f"download_failed ({type(exc).__name__})"
    except Exception:
        tmp_path.unlink(missing_ok=True)
        raise


def _resolve_relative_path(manifest_path_value: str, target_dir: Path) -> Path:
    rel = Path(manifest_path_value)
    # Manifest paths are stored as "ml/models/<model_id>/<file>".
    parts = rel.parts
    if len(parts) >= 3 and parts[0] == "ml" and parts[1] == "models":
        return target_dir.joinpath(*parts[2:])
    return target_dir / rel.name


def main(argv: Optional[list[str]] = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--from-hf",
        action="store_true",
        help="Download verified artifacts from the pinned Hugging Face Hub revision in manifest.json.",
    )
    parser.add_argument(
        "--hf-repo",
        type=str,
        default=None,
        help="Optional override for Hugging Face repo_id (defaults to manifest.json huggingface.repo_id).",
    )
    parser.add_argument(
        "--hf-revision",
        type=str,
        default=None,
        help="Optional override for pinned Hugging Face commit SHA (defaults to manifest.json huggingface.revision).",
    )
    parser.add_argument(
        "--models",
        type=str,
        default=None,
        help="Comma-separated model IDs to download (or 'all'). Defaults to active_model when --from-hf is used.",
    )
    parser.add_argument(
        "--include-pt",
        action="store_true",
        help="Also download PyTorch (.pt) checkpoints (disabled by default for slim ONNX inference containers).",
    )
    parser.add_argument(
        "--target-dir",
        type=Path,
        default=Path("ml/models"),
        help="Target directory for downloaded model artifacts (default: ml/models).",
    )
    parser.add_argument(
        "--source-zip",
        type=str,
        default=None,
        help="Optional local path or HTTPS URL to a model weights archive (.zip) to extract into target dir.",
    )
    parser.add_argument(
        "--source-dir",
        type=Path,
        default=None,
        help="Optional local directory containing v1_yolo11n_25ep/, v2_yolo11n_60ep/, v3_yolo11s_40ep/.",
    )
    args = parser.parse_args(argv)

    if not MANIFEST_PATH.exists():
        print(f"Missing {MANIFEST_PATH}")
        return 1

    manifest = json.loads(MANIFEST_PATH.read_text(encoding="utf-8"))
    active_key = manifest["active_model"]
    active_entry = manifest["models"][active_key]
    target_dir: Path = args.target_dir
    target_dir.mkdir(parents=True, exist_ok=True)

    # Determine selected models when downloading from Hugging Face Hub.
    if args.models:
        if args.models.strip().lower() == "all":
            selected_models = list(manifest["models"].keys())
        else:
            selected_models = [m.strip() for m in args.models.split(",") if m.strip()]
            unknown = [m for m in selected_models if m not in manifest["models"]]
            if unknown:
                print(f"Unknown model ID(s): {', '.join(unknown)}")
                return 1
    else:
        selected_models = [active_key] if args.from_hf else list(manifest["models"].keys())

    if args.from_hf:
        hf_cfg = manifest.get("huggingface", {})
        repo_id = args.hf_repo or hf_cfg.get("repo_id")
        revision = args.hf_revision or hf_cfg.get("revision")
        if not repo_id or not revision:
            print("Missing huggingface.repo_id or huggingface.revision in manifest.json")
            return 1

        print(f"Acquiring from Hugging Face: {repo_id}@{revision[:12]} (models={','.join(selected_models)}, include_pt={args.include_pt})")
        for model_id in selected_models:
            entry = manifest["models"][model_id]
            pairs = [("onnx_path", "onnx_sha256")]
            if args.include_pt:
                pairs.append(("pt_path", "pt_sha256"))
            for path_key, sha_key in pairs:
                dest = _resolve_relative_path(entry[path_key], target_dir)
                expected = entry.get(sha_key)
                ok_existing, info_existing = _verify_file(dest, expected)
                if ok_existing:
                    print(f"  [CACHED] {model_id} {path_key}: {dest} (sha256={info_existing[:16]}...)")
                    continue
                hf_file = f"{model_id}/{Path(entry[path_key]).name}"
                url = build_hf_resolve_url(repo_id, revision, hf_file)
                print(f"  [DOWNLOAD] {model_id} {path_key} -> {dest}")
                ok_dl, info_dl = download_verified_file(url, dest, expected)
                if not ok_dl:
                    print(f"  [FAIL] {model_id} {path_key}: {info_dl}")
                    return 1
                size_mb = dest.stat().st_size / (1024 * 1024)
                print(f"  [OK] {model_id} {path_key}: {size_mb:.2f} MB (sha256={info_dl[:16]}...)")

    if args.source_zip:
        if args.source_zip.startswith(("http://", "https://")):
            tmp_zip = target_dir / "_download_models.zip"
            print(f"Downloading model archive from {args.source_zip}...")
            urllib.request.urlretrieve(args.source_zip, tmp_zip)
            with zipfile.ZipFile(tmp_zip, "r") as zf:
                zf.extractall(target_dir)
            tmp_zip.unlink(missing_ok=True)
        else:
            with zipfile.ZipFile(args.source_zip, "r") as zf:
                zf.extractall(target_dir)

    if args.source_dir and args.source_dir.exists():
        for sub in ("v1_yolo11n_25ep", "v2_yolo11n_60ep", "v3_yolo11s_40ep"):
            src = args.source_dir / sub
            if src.exists():
                dst = target_dir / sub
                dst.mkdir(parents=True, exist_ok=True)
                for f in ("best.pt", "best.onnx"):
                    if (src / f).exists():
                        shutil.copy2(src / f, dst / f)

    # Mirror active model to root best.onnx (and best.pt if present)
    active_onnx = _resolve_relative_path(active_entry["onnx_path"], target_dir)
    active_pt = _resolve_relative_path(active_entry["pt_path"], target_dir)
    root_onnx = target_dir / "best.onnx"
    root_pt = target_dir / "best.pt"
    if active_onnx.exists():
        ok_root, _ = _verify_file(root_onnx, active_entry.get("onnx_sha256"))
        if not ok_root:
            shutil.copy2(active_onnx, root_onnx)
    if active_pt.exists():
        ok_root_pt, _ = _verify_file(root_pt, active_entry.get("pt_sha256"))
        if not ok_root_pt:
            shutil.copy2(active_pt, root_pt)

    print(f"Active model: {active_key}")
    all_ok = True
    for model_id in selected_models:
        entry = manifest["models"][model_id]
        keys = [("onnx_path", "onnx_sha256")]
        if args.include_pt or not args.from_hf:
            keys.append(("pt_path", "pt_sha256"))
        for key, sha_key in keys:
            p = _resolve_relative_path(entry[key], target_dir)
            expected = entry.get(sha_key)
            ok, info = _verify_file(p, expected)
            status = "OK" if ok else "FAIL"
            if not ok and (model_id == active_key or args.from_hf):
                all_ok = False
            size_mb = f"{p.stat().st_size / (1024*1024):.2f} MB" if p.exists() else "0.00 MB"
            print(f"  [{status}] {model_id} {key}: {p} ({size_mb}, sha256={info[:16]}...)")

    if active_key in selected_models:
        ok_r, info_r = _verify_file(root_onnx, active_entry.get("onnx_sha256"))
        if not ok_r:
            all_ok = False
        print(f"  [{'OK' if ok_r else 'FAIL'}] root_onnx: {root_onnx} (sha256={info_r[:16]}...)")
        if args.include_pt or not args.from_hf:
            ok_rp, info_rp = _verify_file(root_pt, active_entry.get("pt_sha256"))
            if not ok_rp:
                all_ok = False
            print(f"  [{'OK' if ok_rp else 'FAIL'}] root_pt: {root_pt} (sha256={info_rp[:16]}...)")

    if not all_ok:
        print(
            "\nModel weights missing or invalid. Use --from-hf (default: V2 ONNX), "
            "--source-zip, or --source-dir."
        )
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
