"""Generate annotated sample images covering all 12 Construction-PPE classes."""

from __future__ import annotations

import argparse
import json
from pathlib import Path
from typing import Optional

import cv2
import yaml

CLASS_COLORS: dict[int, tuple[int, int, int]] = {
    0: (46, 204, 113),    # helmet - green
    1: (52, 152, 219),    # gloves - blue
    2: (241, 196, 15),    # vest - yellow
    3: (26, 188, 156),    # boots - teal
    4: (155, 89, 182),    # goggles - purple
    5: (230, 126, 34),    # Person - orange
    6: (0, 0, 255),       # no_helmet - red (BGR)
    7: (0, 69, 255),      # no_goggle - orange-red
    8: (0, 105, 255),     # no_gloves - amber-red
    9: (19, 69, 139),     # no_boots - dark red-brown
    10: (255, 255, 0),    # forklift - cyan
    11: (0, 0, 200),      # no_vest - crimson
}


def find_dataset_root(base_dir: Path) -> Path:
    if (base_dir / "data.yaml").exists():
        return base_dir
    nested = base_dir / "construction-ppe"
    if (nested / "data.yaml").exists():
        return nested
    raise FileNotFoundError(f"Could not locate data.yaml under {base_dir}")


def select_representative_images(
    dataset_root: Path, split: str = "val", max_samples: int = 8
) -> list[tuple[Path, Path, set[int]]]:
    """Greedily select images that maximize coverage across all 12 classes."""
    img_dir = dataset_root / "images" / split
    lbl_dir = dataset_root / "labels" / split

    candidates: list[tuple[Path, Path, set[int]]] = []
    for lbl_path in sorted(lbl_dir.glob("*.txt")):
        img_path = None
        for ext in (".jpg", ".jpeg", ".png"):
            cand = img_dir / f"{lbl_path.stem}{ext}"
            if cand.exists():
                img_path = cand
                break
        if img_path is None:
            continue
        classes = {
            int(line.split()[0])
            for line in lbl_path.read_text(encoding="utf-8").splitlines()
            if line.strip()
        }
        if classes:
            candidates.append((img_path, lbl_path, classes))

    selected: list[tuple[Path, Path, set[int]]] = []
    covered: set[int] = set()
    remaining = list(candidates)

    while len(selected) < max_samples and remaining:
        # Prioritize images adding the most uncovered classes, then total classes
        best = max(
            remaining,
            key=lambda item: (len(item[2] - covered), len(item[2])),
        )
        selected.append(best)
        covered |= best[2]
        remaining.remove(best)
        if len(covered) == 12 and len(selected) >= 6:
            break

    return selected


def draw_annotations(
    img_path: Path, lbl_path: Path, class_names: dict[int, str]
) -> tuple[any, int]:
    """Draw YOLO ground-truth bounding boxes onto an image."""
    img = cv2.imread(str(img_path))
    if img is None:
        raise RuntimeError(f"Failed to read image: {img_path}")
    h, w = img.shape[:2]
    thickness = max(2, int(round(min(h, w) / 400)))
    font_scale = max(0.5, min(h, w) / 1400.0)

    box_count = 0
    for line in lbl_path.read_text(encoding="utf-8").splitlines():
        parts = line.strip().split()
        if len(parts) != 5:
            continue
        cid = int(parts[0])
        xc, yc, bw, bh = (float(v) for v in parts[1:])
        x1 = max(0, int((xc - bw / 2.0) * w))
        y1 = max(0, int((yc - bh / 2.0) * h))
        x2 = min(w - 1, int((xc + bw / 2.0) * w))
        y2 = min(h - 1, int((yc + bh / 2.0) * h))

        color = CLASS_COLORS.get(cid, (255, 255, 255))
        label = class_names.get(cid, str(cid))
        cv2.rectangle(img, (x1, y1), (x2, y2), color, thickness)

        (tw, th), _ = cv2.getTextSize(label, cv2.FONT_HERSHEY_SIMPLEX, font_scale, 1)
        y_text = max(y1 - 4, th + 4)
        cv2.rectangle(img, (x1, y_text - th - 4), (x1 + tw + 4, y_text + 2), color, -1)
        cv2.putText(
            img,
            label,
            (x1 + 2, y_text - 2),
            cv2.FONT_HERSHEY_SIMPLEX,
            font_scale,
            (255, 255, 255),
            1,
            cv2.LINE_AA,
        )
        box_count += 1

    return img, box_count


def main(argv: Optional[list[str]] = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--data-dir", type=Path, default=Path("data/construction-ppe"))
    parser.add_argument("--output-dir", type=Path, default=Path("docs/samples"))
    parser.add_argument("--split", default="val", choices=("train", "val"))
    parser.add_argument("--max-samples", type=int, default=6)
    args = parser.parse_args(argv)

    dataset_root = find_dataset_root(args.data_dir)
    cfg = yaml.safe_load((dataset_root / "data.yaml").read_text(encoding="utf-8"))
    raw_names = cfg["names"]
    class_names = (
        {i: n for i, n in enumerate(raw_names)}
        if isinstance(raw_names, list)
        else {int(k): v for k, v in raw_names.items()}
    )

    selected = select_representative_images(dataset_root, args.split, args.max_samples)
    args.output_dir.mkdir(parents=True, exist_ok=True)

    manifest = []
    covered_classes: set[int] = set()
    for idx, (img_path, lbl_path, classes) in enumerate(selected, start=1):
        annotated, box_count = draw_annotations(img_path, lbl_path, class_names)
        out_name = f"sample_{idx:02d}_{img_path.stem}.jpg"
        out_path = args.output_dir / out_name
        cv2.imwrite(str(out_path), annotated)
        covered_classes |= classes
        manifest.append(
            {
                "sample_file": out_name,
                "source_image": img_path.name,
                "split": args.split,
                "box_count": box_count,
                "classes_present": sorted(class_names[c] for c in classes),
            }
        )

    summary = {
        "samples_generated": len(manifest),
        "classes_covered_count": len(covered_classes),
        "classes_covered": sorted(class_names[c] for c in covered_classes),
        "samples": manifest,
    }
    (args.output_dir / "manifest.json").write_text(
        json.dumps(summary, indent=2), encoding="utf-8"
    )
    print(f"Generated {len(manifest)} annotated samples in {args.output_dir}")
    print(f"Classes covered: {len(covered_classes)}/12 -> {summary['classes_covered']}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
