"""Generate dataset statistics and markdown/JSON reports for Construction-PPE."""

from __future__ import annotations

import argparse
import json
from collections import Counter, defaultdict
from pathlib import Path
from typing import Any, Optional

import numpy as np
import yaml
from PIL import Image

IMAGE_EXTENSIONS = {".jpg", ".jpeg", ".png", ".bmp", ".webp", ".tif", ".tiff"}


def find_dataset_root(base_dir: Path) -> Path:
    """Resolve the directory containing data.yaml."""
    if (base_dir / "data.yaml").exists():
        return base_dir
    nested = base_dir / "construction-ppe"
    if (nested / "data.yaml").exists():
        return nested
    raise FileNotFoundError(f"Could not locate data.yaml under {base_dir}")


def compute_stats(dataset_root: Path) -> dict[str, Any]:
    """Compute image, class, and bounding box statistics across splits."""
    with (dataset_root / "data.yaml").open("r", encoding="utf-8") as fh:
        data_cfg = yaml.safe_load(fh)

    raw_names = data_cfg.get("names", {})
    if isinstance(raw_names, list):
        class_names = {i: name for i, name in enumerate(raw_names)}
    else:
        class_names = {int(k): v for k, v in raw_names.items()}

    split_stats: dict[str, Any] = {}
    overall_class_boxes: Counter[int] = Counter()
    overall_class_images: Counter[int] = Counter()
    all_widths: list[int] = []
    all_heights: list[int] = []
    all_boxes_per_image: list[int] = []
    all_box_areas: list[float] = []
    orientation_counts: Counter[str] = Counter()
    format_counts: Counter[str] = Counter()

    for split in ("train", "val"):
        img_dir = dataset_root / "images" / split
        lbl_dir = dataset_root / "labels" / split
        if not img_dir.exists():
            continue

        images = sorted(
            p for p in img_dir.iterdir() if p.is_file() and p.suffix.lower() in IMAGE_EXTENSIONS
        )
        split_class_boxes: Counter[int] = Counter()
        split_class_images: Counter[int] = Counter()
        split_boxes_per_image: list[int] = []

        for img_path in images:
            with Image.open(img_path) as im:
                w, h = im.size
                fmt = im.format or img_path.suffix.lstrip(".").upper()
            all_widths.append(w)
            all_heights.append(h)
            format_counts[fmt] += 1
            if w > h:
                orientation_counts["landscape"] += 1
            elif h > w:
                orientation_counts["portrait"] += 1
            else:
                orientation_counts["square"] += 1

            lbl_path = lbl_dir / f"{img_path.stem}.txt"
            if not lbl_path.exists():
                split_boxes_per_image.append(0)
                all_boxes_per_image.append(0)
                continue

            lines = [
                ln.strip()
                for ln in lbl_path.read_text(encoding="utf-8").splitlines()
                if ln.strip()
            ]
            split_boxes_per_image.append(len(lines))
            all_boxes_per_image.append(len(lines))

            seen_classes_in_img: set[int] = set()
            for ln in lines:
                parts = ln.split()
                cls_id = int(parts[0])
                bw, bh = float(parts[3]), float(parts[4])
                split_class_boxes[cls_id] += 1
                overall_class_boxes[cls_id] += 1
                seen_classes_in_img.add(cls_id)
                all_box_areas.append(bw * bh)

            for cls_id in seen_classes_in_img:
                split_class_images[cls_id] += 1
                overall_class_images[cls_id] += 1

        split_stats[split] = {
            "image_count": len(images),
            "total_boxes": int(sum(split_class_boxes.values())),
            "boxes_per_image": {
                "min": int(min(split_boxes_per_image)) if split_boxes_per_image else 0,
                "max": int(max(split_boxes_per_image)) if split_boxes_per_image else 0,
                "mean": round(float(np.mean(split_boxes_per_image)), 2) if split_boxes_per_image else 0.0,
                "median": float(np.median(split_boxes_per_image)) if split_boxes_per_image else 0.0,
            },
            "class_box_counts": {
                class_names[cid]: split_class_boxes.get(cid, 0)
                for cid in sorted(class_names)
            },
            "class_image_counts": {
                class_names[cid]: split_class_images.get(cid, 0)
                for cid in sorted(class_names)
            },
        }

    total_images = sum(s["image_count"] for s in split_stats.values())
    total_boxes = int(sum(overall_class_boxes.values()))

    class_distribution = []
    for cid in sorted(class_names):
        name = class_names[cid]
        boxes = overall_class_boxes.get(cid, 0)
        imgs = overall_class_images.get(cid, 0)
        pct = round((boxes / total_boxes) * 100.0, 2) if total_boxes else 0.0
        class_distribution.append(
            {
                "class_id": cid,
                "class_name": name,
                "total_boxes": boxes,
                "percentage": pct,
                "image_presence": imgs,
                "train_boxes": split_stats.get("train", {}).get("class_box_counts", {}).get(name, 0),
                "val_boxes": split_stats.get("val", {}).get("class_box_counts", {}).get(name, 0),
            }
        )

    return {
        "dataset_name": "Ultralytics Construction-PPE",
        "num_classes": len(class_names),
        "class_names": class_names,
        "total_images": total_images,
        "total_boxes": total_boxes,
        "splits": split_stats,
        "image_resolutions": {
            "width_min": int(min(all_widths)) if all_widths else 0,
            "width_max": int(max(all_widths)) if all_widths else 0,
            "width_median": float(np.median(all_widths)) if all_widths else 0.0,
            "height_min": int(min(all_heights)) if all_heights else 0,
            "height_max": int(max(all_heights)) if all_heights else 0,
            "height_median": float(np.median(all_heights)) if all_heights else 0.0,
            "orientations": dict(orientation_counts),
            "formats": dict(format_counts),
        },
        "annotation_statistics": {
            "boxes_per_image_min": int(min(all_boxes_per_image)) if all_boxes_per_image else 0,
            "boxes_per_image_max": int(max(all_boxes_per_image)) if all_boxes_per_image else 0,
            "boxes_per_image_mean": round(float(np.mean(all_boxes_per_image)), 2) if all_boxes_per_image else 0.0,
            "boxes_per_image_median": float(np.median(all_boxes_per_image)) if all_boxes_per_image else 0.0,
            "normalized_box_area_mean": round(float(np.mean(all_box_areas)), 5) if all_box_areas else 0.0,
            "normalized_box_area_median": round(float(np.median(all_box_areas)), 5) if all_box_areas else 0.0,
        },
        "class_distribution": class_distribution,
    }


def render_markdown(stats: dict[str, Any], validation_path: Optional[Path]) -> str:
    """Render a human-readable Markdown dataset report."""
    lines = [
        "# Construction-PPE Dataset Report",
        "",
        "## 1. Overview",
        "",
        f"- **Dataset**: {stats['dataset_name']}",
        f"- **Total Images**: {stats['total_images']:,}",
        f"- **Total Bounding Boxes**: {stats['total_boxes']:,}",
        f"- **Number of Classes**: {stats['num_classes']}",
        "",
        "## 2. Split Breakdown",
        "",
        "| Split | Images | Total Boxes | Min Boxes/Img | Max Boxes/Img | Mean Boxes/Img | Median Boxes/Img |",
        "| --- | ---: | ---: | ---: | ---: | ---: | ---: |",
    ]
    for split, s in stats["splits"].items():
        bpi = s["boxes_per_image"]
        lines.append(
            f"| `{split}` | {s['image_count']:,} | {s['total_boxes']:,} | "
            f"{bpi['min']} | {bpi['max']} | {bpi['mean']:.2f} | {bpi['median']:.1f} |"
        )

    res = stats["image_resolutions"]
    ann = stats["annotation_statistics"]
    lines.extend(
        [
            "",
            "## 3. Image Resolution & Format Summary",
            "",
            f"- **Width (px)**: min `{res['width_min']}`, median `{res['width_median']:.0f}`, max `{res['width_max']}`",
            f"- **Height (px)**: min `{res['height_min']}`, median `{res['height_median']:.0f}`, max `{res['height_max']}`",
            f"- **Orientations**: {res['orientations']}",
            f"- **Formats**: {res['formats']}",
            "",
            "## 4. Annotation Statistics",
            "",
            f"- **Boxes per image**: min `{ann['boxes_per_image_min']}`, median `{ann['boxes_per_image_median']:.1f}`, mean `{ann['boxes_per_image_mean']:.2f}`, max `{ann['boxes_per_image_max']}`",
            f"- **Normalized bounding box area**: mean `{ann['normalized_box_area_mean']:.5f}`, median `{ann['normalized_box_area_median']:.5f}`",
            "",
            "## 5. Class Distribution",
            "",
            "| ID | Class Name | Train Boxes | Val Boxes | Total Boxes | Share (%) | Images Containing Class |",
            "| ---: | --- | ---: | ---: | ---: | ---: | ---: |",
        ]
    )
    for row in stats["class_distribution"]:
        lines.append(
            f"| {row['class_id']} | `{row['class_name']}` | {row['train_boxes']:,} | "
            f"{row['val_boxes']:,} | {row['total_boxes']:,} | {row['percentage']:.2f}% | {row['image_presence']:,} |"
        )

    if validation_path and validation_path.exists():
        val_data = json.loads(validation_path.read_text(encoding="utf-8"))
        summary = val_data.get("summary", {})
        lines.extend(
            [
                "",
                "## 6. Data Integrity Validation Summary",
                "",
                "| Check | Count |",
                "| --- | ---: |",
            ]
        )
        for k, v in summary.items():
            lines.append(f"| `{k}` | {v} |")

    lines.append("")
    return "\n".join(lines)


def main(argv: Optional[list[str]] = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--data-dir",
        type=Path,
        default=Path("data/construction-ppe"),
        help="Path to extracted dataset directory",
    )
    parser.add_argument(
        "--validation-report",
        type=Path,
        default=Path("ml/reports/validation_report.json"),
        help="Optional validation JSON report to include in markdown",
    )
    parser.add_argument(
        "--json-out",
        type=Path,
        default=Path("ml/reports/dataset_report.json"),
        help="Output JSON statistics path",
    )
    parser.add_argument(
        "--md-out",
        type=Path,
        default=Path("docs/dataset-report.md"),
        help="Output Markdown report path",
    )
    args = parser.parse_args(argv)

    dataset_root = find_dataset_root(args.data_dir)
    stats = compute_stats(dataset_root)

    args.json_out.parent.mkdir(parents=True, exist_ok=True)
    args.json_out.write_text(json.dumps(stats, indent=2), encoding="utf-8")

    md_text = render_markdown(stats, args.validation_report)
    args.md_out.parent.mkdir(parents=True, exist_ok=True)
    args.md_out.write_text(md_text, encoding="utf-8")

    print(f"JSON report written to {args.json_out}")
    print(f"Markdown report written to {args.md_out}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
