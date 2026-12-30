"""Evaluate baseline and candidate ONNX models on the reviewed external test dataset."""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path
from typing import Any

import cv2
import numpy as np

REPO_ROOT = Path(__file__).resolve().parents[2]
if str(REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(REPO_ROOT))

from ml.inference.base import DEFAULT_CLASS_NAMES
from ml.inference.onnx_engine import PPEInferenceEngine


def compute_iou(a: tuple[float, float, float, float], b: tuple[float, float, float, float]) -> float:
    x1, y1 = max(a[0], b[0]), max(a[1], b[1])
    x2, y2 = min(a[2], b[2]), min(a[3], b[3])
    inter = max(0.0, x2 - x1) * max(0.0, y2 - y1)
    area_a = max(0.0, a[2] - a[0]) * max(0.0, a[3] - a[1])
    area_b = max(0.0, b[2] - b[0]) * max(0.0, b[3] - b[1])
    union = area_a + area_b - inter
    return inter / union if union > 0 else 0.0


def evaluate_model(onnx_path: Path, data_dir: Path, conf: float = 0.25) -> dict[str, Any]:
    img_dir = data_dir / "images"
    lbl_dir = data_dir / "labels"
    if not lbl_dir.exists() or not any(lbl_dir.glob("*.txt")):
        raise FileNotFoundError(
            f"No reviewed YOLO labels found in {lbl_dir}. Complete human review first."
        )

    engine = PPEInferenceEngine(
        onnx_path, conf_threshold=conf, iou_threshold=0.45, intra_op_num_threads=6, inter_op_num_threads=1
    )

    annotated_classes: set[int] = set()
    samples: list[tuple[Path, dict[int, list[tuple[float, float, float, float]]], list[Any]]] = []

    for lbl_p in sorted(lbl_dir.glob("*.txt")):
        img_p = next((img_dir / f"{lbl_p.stem}{e}" for e in (".jpg", ".jpeg", ".png") if (img_dir / f"{lbl_p.stem}{e}").exists()), None)
        if img_p is None:
            continue
        bgr = cv2.imread(str(img_p))
        h, w = bgr.shape[:2]
        gt_map: dict[int, list[tuple[float, float, float, float]]] = {}
        for line in lbl_p.read_text(encoding="utf-8").splitlines():
            parts = line.strip().split()
            if len(parts) != 5:
                continue
            cid = int(parts[0])
            annotated_classes.add(cid)
            xc, yc, bw, bh = (float(v) for v in parts[1:])
            gt_map.setdefault(cid, []).append(
                ((xc - bw / 2) * w, (yc - bh / 2) * h, (xc + bw / 2) * w, (yc + bh / 2) * h)
            )
        res = engine.predict_image(bgr)
        samples.append((img_p, gt_map, res.detections))

    per_class: dict[str, Any] = {}
    tot_tp = tot_fp = tot_fn = 0

    for cid in sorted(annotated_classes):
        cname = DEFAULT_CLASS_NAMES[cid] if cid < len(DEFAULT_CLASS_NAMES) else str(cid)
        tp = fp = fn = 0
        for _, gt_map, dets in samples:
            gt_list = gt_map.get(cid, [])
            preds = sorted([d for d in dets if d.class_id == cid], key=lambda d: d.confidence, reverse=True)
            matched: set[int] = set()
            for p in preds:
                best_i, best_iou = -1, 0.0
                for gi, gbox in enumerate(gt_list):
                    if gi in matched:
                        continue
                    iou = compute_iou(p.bbox_xyxy, gbox)
                    if iou >= 0.50 and iou > best_iou:
                        best_iou, best_i = iou, gi
                if best_i >= 0:
                    matched.add(best_i)
                    tp += 1
                else:
                    fp += 1
            fn += len(gt_list) - len(matched)

        tot_tp += tp
        tot_fp += fp
        tot_fn += fn
        prec = tp / (tp + fp) if (tp + fp) > 0 else 0.0
        rec = tp / (tp + fn) if (tp + fn) > 0 else 0.0
        per_class[cname] = {
            "gt_instances": tp + fn,
            "tp": tp,
            "fp": fp,
            "fn": fn,
            "precision": round(prec, 4),
            "recall": round(rec, 4),
        }

    overall_p = tot_tp / (tot_tp + tot_fp) if (tot_tp + tot_fp) > 0 else 0.0
    overall_r = tot_tp / (tot_tp + tot_fn) if (tot_tp + tot_fn) > 0 else 0.0
    return {
        "model": str(onnx_path),
        "images_evaluated": len(samples),
        "evaluated_classes": [DEFAULT_CLASS_NAMES[c] for c in sorted(annotated_classes)],
        "overall": {
            "tp": tot_tp,
            "fp": tot_fp,
            "fn": tot_fn,
            "precision": round(overall_p, 4),
            "recall": round(overall_r, 4),
        },
        "per_class": per_class,
    }


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--onnx", type=Path, default=Path("ml/models/v1_yolo11n_25ep/best.onnx"))
    parser.add_argument("--data-dir", type=Path, default=Path("data/external-test"))
    parser.add_argument("--conf", type=float, default=0.25)
    parser.add_argument("--output", type=Path, default=Path("ml/reports/external_eval_report.json"))
    args = parser.parse_args()

    rep = evaluate_model(args.onnx, args.data_dir, args.conf)
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(json.dumps(rep, indent=2), encoding="utf-8")
    print(json.dumps(rep, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
