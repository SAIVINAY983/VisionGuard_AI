"""Download and extract the official Ultralytics Construction-PPE dataset."""

from __future__ import annotations

import argparse
import hashlib
import os
import zipfile
from pathlib import Path
from typing import Optional

import requests

DEFAULT_DATASET_URL = (
    "https://github.com/ultralytics/assets/releases/download/v0.0.0/construction-ppe.zip"
)
DEFAULT_OUTPUT_DIR = Path("data/construction-ppe")


def compute_sha256(file_path: Path, chunk_size: int = 1024 * 1024) -> str:
    """Compute SHA-256 hex digest for a file."""
    digest = hashlib.sha256()
    with file_path.open("rb") as fh:
        while chunk := fh.read(chunk_size):
            digest.update(chunk)
    return digest.hexdigest()


def download_file(url: str, dest: Path, timeout: int = 60) -> None:
    """Stream-download a file from url to dest."""
    dest.parent.mkdir(parents=True, exist_ok=True)
    with requests.get(url, stream=True, timeout=timeout, allow_redirects=True) as resp:
        resp.raise_for_status()
        total_bytes = int(resp.headers.get("content-length", 0))
        downloaded = 0
        with dest.open("wb") as fh:
            for chunk in resp.iter_content(chunk_size=1024 * 256):
                if not chunk:
                    continue
                fh.write(chunk)
                downloaded += len(chunk)
        print(
            f"Downloaded {dest} ({downloaded / (1024 * 1024):.2f} MB"
            + (f" / {total_bytes / (1024 * 1024):.2f} MB" if total_bytes else "")
            + ")"
        )


def extract_zip(zip_path: Path, extract_dir: Path) -> None:
    """Extract zip_path safely into extract_dir."""
    extract_dir.mkdir(parents=True, exist_ok=True)
    with zipfile.ZipFile(zip_path, "r") as zf:
        zf.extractall(extract_dir)
        print(f"Extracted {len(zf.namelist())} entries into {extract_dir}")


def main(argv: Optional[list[str]] = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--url",
        default=os.environ.get("DATASET_URL", DEFAULT_DATASET_URL),
        help="Dataset archive URL",
    )
    parser.add_argument(
        "--output-dir",
        type=Path,
        default=Path(os.environ.get("DATASET_DIR", str(DEFAULT_OUTPUT_DIR))),
        help="Directory to extract dataset into",
    )
    parser.add_argument(
        "--force",
        action="store_true",
        help="Re-download and re-extract even if files already exist",
    )
    args = parser.parse_args(argv)

    zip_path = args.output_dir.parent / "construction-ppe.zip"
    if not zip_path.exists() or args.force:
        print(f"Fetching dataset from {args.url} ...")
        download_file(args.url, zip_path)
    else:
        print(f"Archive already exists at {zip_path}; skipping download.")

    sha256 = compute_sha256(zip_path)
    print(f"Archive SHA-256: {sha256}")

    if not args.output_dir.exists() or not any(args.output_dir.iterdir()) or args.force:
        extract_zip(zip_path, args.output_dir)
    else:
        print(f"Dataset directory {args.output_dir} is non-empty; skipping extraction.")

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
