"""Validate YOLO dataset integrity: corrupt images, missing labels, invalid boxes, and duplicates."""

from __future__ import annotations

import argparse
import hashlib
import json
from collections import defaultdict
from pathlib import Path
from typing import Any, Optional

import numpy as np
import yaml
from PIL import Image, UnidentifiedImageError

IMAGE_EXTENSIONS = {".jpg", ".jpeg", ".png", ".bmp", ".webp", ".tif", ".tiff"}
EPSILON = 1e-4


def find_dataset_root(base_dir: Path) -> Path:
    """Resolve the directory containing data.yaml."""
    if (base_dir / "data.yaml").exists():
        return base_dir
    nested = base_dir / "construction-ppe"
    if (nested / "data.yaml").exists():
        return nested
    raise FileNotFoundError(f"Could not locate data.yaml under {base_dir}")


def compute_sha256(path: Path) -> str:
    """Return SHA-256 hex digest of a file."""
    digest = hashlib.sha256()
    with path.open("rb") as fh:
        while chunk := fh.read(1024 * 1024):
            digest.update(chunk)
    return digest.hexdigest()


def compute_dhash(img: Image.Image, hash_size: int = 8) -> int:
    """Compute 64-bit difference hash (dHash) for near-duplicate detection."""
    gray = img.convert("L").resize((hash_size + 1, hash_size), Image.Resampling.LANCZOS)
    pixels = np.asarray(gray, dtype=np.int16)
    diff = pixels[:, 1:] > pixels[:, :-1]
    bits = 0
    for val in diff.flatten():
        bits = (bits << 1) | int(bool(val))
    return bits


def validate_bbox_line(
    line: str, valid_class_ids: set[int]
) -> tuple[bool, Optional[str]]:
    """Validate a single YOLO detection label row: <cls> <xc> <yc> <w> <h>."""
    parts = line.strip().split()
    if len(parts) != 5:
        return False, f"expected 5 fields, got {len(parts)}"

    try:
        cls_id = int(parts[0])
        xc, yc, w, h = (float(x) for x in parts[1:])
    except ValueError as exc:
        return False, f"parse error: {exc}"

    if cls_id not in valid_class_ids:
        return False, f"unknown class_id {cls_id}"

    if not all(np.isfinite([xc, yc, w, h])):
        return False, "non-finite coordinate"

    if w <= 0.0 or h <= 0.0:
        return False, f"non-positive dimensions (w={w}, h={h})"

    if not (0.0 <= xc <= 1.0 and 0.0 <= yc <= 1.0 and w <= 1.0 and h <= 1.0):
        return False, f"normalized values out of [0,1]: ({xc}, {yc}, {w}, {h})"

    x_min, x_max = xc - w / 2.0, xc + w / 2.0
    y_min, y_max = yc - h / 2.0, yc + h / 2.0
    if (
        x_min < -EPSILON
        or y_min < -EPSILON
        or x_max > 1.0 + EPSILON
        or y_max > 1.0 + EPSILON
    ):
        return False, (
            f"box exceeds image bounds: "
            f"[{x_min:.5f}, {y_min:.5f}, {x_max:.5f}, {y_max:.5f}]"
        )

    return True, None


def validate_dataset(dataset_root: Path) -> dict[str, Any]:
    """Run all integrity checks across train and val splits."""
    with (dataset_root / "data.yaml").open("r", encoding="utf-8") as fh:
        data_cfg = yaml.safe_load(fh)

    names = data_cfg.get("names", {})
    if isinstance(names, list):
        valid_class_ids = set(range(len(names)))
    else:
        valid_class_ids = {int(k) for k in names.keys()}

    corrupt_images: list[dict[str, str]] = []
    missing_labels: list[str] = []
    orphan_labels: list[str] = []
    empty_label_files: list[str] = []
    invalid_boxes: list[dict[str, Any]] = []

    sha256_map: dict[str, list[str]] = defaultdict(list)
    dhash_entries: list[tuple[str, int]] = []
    split_counts: dict[str, dict[str, int]] = {}

    for split in ("train", "val"):
        img_dir = dataset_root / "images" / split
        lbl_dir = dataset_root / "labels" / split
        if not img_dir.exists():
            continue

        images = sorted(
            p for p in img_dir.iterdir() if p.is_file() and p.suffix.lower() in IMAGE_EXTENSIONS
        )
        labels = sorted(p for p in lbl_dir.iterdir() if p.is_file() and p.suffix.lower() == ".txt") if lbl_dir.exists() else []

        img_stems = {p.stem: p for p in images}
        lbl_stems = {p.stem: p for p in labels}

        for stem, img_path in img_stems.items():
            if stem not in lbl_stems:
                missing_labels.append(str(img_path.relative_to(dataset_root)))

        for stem, lbl_path in lbl_stems.items():
            if stem not in img_stems:
                orphan_labels.append(str(lbl_path.relative_to(dataset_root)))

        valid_img_count = 0
        box_count = 0

        for img_path in images:
            rel_img = str(img_path.relative_to(dataset_root))
            sha256_map[compute_sha256(img_path)].append(rel_img)
            try:
                with Image.open(img_path) as im:
                    im.verify()
                with Image.open(img_path) as im:
                    im.load()
                    dhash_entries.append((rel_img, compute_dhash(im)))
                valid_img_count += 1
            except (UnidentifiedImageError, OSError, SyntaxError, ValueError) as exc:
                corrupt_images.append({"file": rel_img, "error": str(exc)})

        for lbl_path in labels:
            rel_lbl = str(lbl_path.relative_to(dataset_root))
            lines = [
                ln for ln in lbl_path.read_text(encoding="utf-8").splitlines() if ln.strip()
            ]
            if not lines:
                empty_label_files.append(rel_lbl)
                continue
            for idx, ln in enumerate(lines, start=1):
                ok, reason = validate_bbox_line(ln, valid_class_ids)
                if not ok:
                    invalid_boxes.append(
                        {"file": rel_lbl, "line": idx, "content": ln, "reason": reason}
                    )
                else:
                    box_count += 1

        split_counts[split] = {
            "images": len(images),
            "valid_images": valid_img_count,
            "labels": len(labels),
            "valid_boxes": box_count,
        }

    exact_duplicates = [
        {"sha256": digest, "files": files}
        for digest, files in sha256_map.items()
        if len(files) > 1
    ]

    # Pairwise dHash check for exact perceptual matches (hamming == 0)
    # Exclude pairs already flagged as exact SHA-256 duplicates.
    exact_dup_sets = {tuple(sorted(d["files"])) for d in exact_duplicates}
    dhash_map: dict[int, list[str]] = defaultdict(list)
    for rel_path, hval in dhash_entries:
        dhash_map[hval].append(rel_path)

    perceptual_duplicates = [
        {"dhash": f"0x{hval:016x}", "files": files}
        for hval, files in dhash_map.items()
        if len(files) > 1 and tuple(sorted(files)) not in exact_dup_sets
    ]

    return {
        "dataset_root": str(dataset_root),
        "splits": split_counts,
        "summary": {
            "corrupt_images_count": len(corrupt_images),
            "missing_labels_count": len(missing_labels),
            "orphan_labels_count": len(orphan_labels),
            "empty_label_files_count": len(empty_label_files),
            "invalid_boxes_count": len(invalid_boxes),
            "exact_duplicate_groups_count": len(exact_duplicates),
            "perceptual_duplicate_groups_count": len(perceptual_duplicates),
        },
        "details": {
            "corrupt_images": corrupt_images,
            "missing_labels": missing_labels,
            "orphan_labels": orphan_labels,
            "empty_label_files": empty_label_files,
            "invalid_boxes": invalid_boxes,
            "exact_duplicates": exact_duplicates,
            "perceptual_duplicates": perceptual_duplicates,
        },
    }


def main(argv: Optional[list[str]] = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--data-dir",
        type=Path,
        default=Path("data/construction-ppe"),
        help="Path to extracted dataset directory",
    )
    parser.add_argument(
        "--output",
        type=Path,
        default=Path("ml/reports/validation_report.json"),
        help="Path to write JSON validation report",
    )
    args = parser.parse_args(argv)

    dataset_root = find_dataset_root(args.data_dir)
    report = validate_dataset(dataset_root)

    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(json.dumps(report, indent=2), encoding="utf-8")

    summary = report["summary"]
    print("Dataset Validation Summary:")
    for key, val in summary.items():
        print(f"  - {key}: {val}")
    print(f"Full report written to {args.output}")

    has_errors = any(
        summary[k] > 0
        for k in (
            "corrupt_images_count",
            "missing_labels_count",
            "orphan_labels_count",
            "invalid_boxes_count",
        )
    )
    return 1 if has_errors else 0


if __name__ == "__main__":
    raise SystemExit(main())
