"""Calibrate confidence thresholds on the validation split for no_helmet and no_vest."""

from __future__ import annotations

import json
import sys
from pathlib import Path
from typing import Any

import cv2
import numpy as np

REPO_ROOT = Path(__file__).resolve().parents[2]
if str(REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(REPO_ROOT))

from ml.inference.onnx_engine import PPEInferenceEngine

TARGET_CLASSES = {6: "no_helmet", 11: "no_vest"}


def compute_iou(a: tuple[float, float, float, float], b: tuple[float, float, float, float]) -> float:
    x1, y1 = max(a[0], b[0]), max(a[1], b[1])
    x2, y2 = min(a[2], b[2]), min(a[3], b[3])
    inter = max(0.0, x2 - x1) * max(0.0, y2 - y1)
    area_a = max(0.0, a[2] - a[0]) * max(0.0, a[3] - a[1])
    area_b = max(0.0, b[2] - b[0]) * max(0.0, b[3] - b[1])
    union = area_a + area_b - inter
    return inter / union if union > 0 else 0.0


def load_gt_boxes(lbl_path: Path, w: int, h: int) -> dict[int, list[tuple[float, float, float, float]]]:
    gt: dict[int, list[tuple[float, float, float, float]]] = {6: [], 11: []}
    if not lbl_path.exists():
        return gt
    for line in lbl_path.read_text(encoding="utf-8").splitlines():
        parts = line.strip().split()
        if len(parts) != 5:
            continue
        cid = int(parts[0])
        if cid not in TARGET_CLASSES:
            continue
        xc, yc, bw, bh = (float(v) for v in parts[1:])
        gt[cid].append(((xc - bw / 2) * w, (yc - bh / 2) * h, (xc + bw / 2) * w, (yc + bh / 2) * h))
    return gt


def main() -> int:
    val_img_dir = Path("data/construction-ppe/construction-ppe/images/val")
    val_lbl_dir = Path("data/construction-ppe/construction-ppe/labels/val")
    imgs = sorted(val_img_dir.glob("*.jpg"))

    engine = PPEInferenceEngine(
        model_path="ml/models/v1_yolo11n_25ep/best.onnx",
        conf_threshold=0.10,
        iou_threshold=0.45,
        intra_op_num_threads=6,
        inter_op_num_threads=1,
    )

    # Run inference once at low conf=0.10 and filter per threshold
    cached: list[tuple[dict[int, list[tuple[float, float, float, float]]], list[Any]]] = []
    for img_p in imgs:
        bgr = cv2.imread(str(img_p))
        h, w = bgr.shape[:2]
        gt = load_gt_boxes(val_lbl_dir / f"{img_p.stem}.txt", w, h)
        res = engine.predict_image(bgr, conf_threshold=0.10)
        cached.append((gt, res.detections))

    thresholds = [0.15, 0.20, 0.25, 0.30, 0.35, 0.40]
    sweep: list[dict[str, Any]] = []

    for thr in thresholds:
        cls_metrics: dict[str, Any] = {}
        for cid, cname in TARGET_CLASSES.items():
            tp = fp = fn = 0
            for gt_map, dets in cached:
                gt_list = gt_map[cid]
                preds = [d for d in dets if d.class_id == cid and d.confidence >= thr]
                preds.sort(key=lambda d: d.confidence, reverse=True)
                matched_gt: set[int] = set()
                for p in preds:
                    best_i = -1
                    best_iou = 0.0
                    for gi, gbox in enumerate(gt_list):
                        if gi in matched_gt:
                            continue
                        iou = compute_iou(p.bbox_xyxy, gbox)
                        if iou >= 0.50 and iou > best_iou:
                            best_iou = iou
                            best_i = gi
                    if best_i >= 0:
                        matched_gt.add(best_i)
                        tp += 1
                    else:
                        fp += 1
                fn += len(gt_list) - len(matched_gt)

            prec = tp / (tp + fp) if (tp + fp) > 0 else 0.0
            rec = tp / (tp + fn) if (tp + fn) > 0 else 0.0
            f1 = 2 * prec * rec / (prec + rec) if (prec + rec) > 0 else 0.0
            cls_metrics[cname] = {
                "tp": tp,
                "fp": fp,
                "fn": fn,
                "precision": round(prec, 4),
                "recall": round(rec, 4),
                "f1": round(f1, 4),
            }
        sweep.append({"conf_threshold": thr, "classes": cls_metrics})
        print(
            f"thr={thr:.2f} | no_helmet P={cls_metrics['no_helmet']['precision']:.3f} R={cls_metrics['no_helmet']['recall']:.3f} F1={cls_metrics['no_helmet']['f1']:.3f} | "
            f"no_vest P={cls_metrics['no_vest']['precision']:.3f} R={cls_metrics['no_vest']['recall']:.3f} F1={cls_metrics['no_vest']['f1']:.3f}"
        )

    out = Path("ml/reports/threshold_calibration_val.json")
    out.write_text(json.dumps({"split": "val", "sweep": sweep}, indent=2), encoding="utf-8")
    print(f"Saved calibration report to {out}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
