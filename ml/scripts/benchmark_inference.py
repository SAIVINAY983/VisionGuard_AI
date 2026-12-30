"""Benchmark PyTorch (CPU) vs ONNX Runtime (CPU) on identical images and thresholds."""

from __future__ import annotations

import argparse
import json
import sys
import time
from pathlib import Path
from typing import Any, Optional

import cv2
import numpy as np

PROJECT_ROOT = Path(__file__).resolve().parents[2]
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))

from ml.inference.onnx_engine import PPEInferenceEngine


def summarize_latencies(latencies_ms: list[float]) -> dict[str, float]:
    """Compute mean, median, p95, and FPS from a list of millisecond timings."""
    arr = np.asarray(latencies_ms, dtype=np.float64)
    mean_ms = float(np.mean(arr))
    return {
        "mean_ms": round(mean_ms, 3),
        "median_ms": round(float(np.median(arr)), 3),
        "p95_ms": round(float(np.percentile(arr, 95)), 3),
        "fps": round(1000.0 / mean_ms, 2) if mean_ms > 0 else 0.0,
    }


def compute_iou(box_a: tuple[float, float, float, float], box_b: tuple[float, float, float, float]) -> float:
    """Compute Intersection over Union between two [x1, y1, x2, y2] boxes."""
    x1 = max(box_a[0], box_b[0])
    y1 = max(box_a[1], box_b[1])
    x2 = min(box_a[2], box_b[2])
    y2 = min(box_a[3], box_b[3])
    inter = max(0.0, x2 - x1) * max(0.0, y2 - y1)
    area_a = max(0.0, box_a[2] - box_a[0]) * max(0.0, box_a[3] - box_a[1])
    area_b = max(0.0, box_b[2] - box_b[0]) * max(0.0, box_b[3] - box_b[1])
    union = area_a + area_b - inter
    return inter / union if union > 0 else 0.0


def benchmark(
    pt_path: Path,
    onnx_path: Path,
    image_dir: Path,
    num_images: int = 50,
    warmup: int = 5,
    imgsz: int = 640,
    conf: float = 0.25,
    iou: float = 0.45,
) -> dict[str, Any]:
    """Run paired PyTorch vs ONNX Runtime CPU benchmark."""
    from ultralytics import YOLO

    images = sorted(image_dir.glob("*.jpg"))[:num_images]
    if not images:
        raise FileNotFoundError(f"No .jpg images found in {image_dir}")

    loaded_imgs = [cv2.imread(str(p)) for p in images]
    loaded_imgs = [im for im in loaded_imgs if im is not None]

    pt_model = YOLO(str(pt_path))
    onnx_engine = PPEInferenceEngine(
        model_path=onnx_path,
        conf_threshold=conf,
        iou_threshold=iou,
        input_size=(imgsz, imgsz),
    )

    # Warm-up
    for im in loaded_imgs[:warmup]:
        pt_model.predict(source=im, imgsz=imgsz, conf=conf, iou=iou, device="cpu", verbose=False)
        onnx_engine.predict_image(im)

    # Benchmark ONNX Runtime (model-only & end-to-end)
    onnx_e2e_ms: list[float] = []
    onnx_model_ms: list[float] = []
    onnx_dets_all = []
    for im in loaded_imgs:
        res = onnx_engine.predict_image(im)
        onnx_e2e_ms.append(res.total_ms)
        onnx_model_ms.append(res.inference_ms)
        onnx_dets_all.append(res.detections)

    # Benchmark PyTorch CPU (model-only from Ultralytics speed dict & end-to-end wall clock)
    pt_e2e_ms: list[float] = []
    pt_model_ms: list[float] = []
    pt_dets_all = []
    for im in loaded_imgs:
        t0 = time.perf_counter()
        preds = pt_model.predict(
            source=im, imgsz=imgsz, conf=conf, iou=iou, device="cpu", verbose=False
        )
        t1 = time.perf_counter()
        pt_e2e_ms.append((t1 - t0) * 1000.0)
        speed = preds[0].speed
        pt_model_ms.append(float(speed.get("inference", 0.0)))

        boxes = preds[0].boxes
        img_dets = []
        if boxes is not None and len(boxes) > 0:
            for xyxy, c, cls_id in zip(
                boxes.xyxy.cpu().numpy(),
                boxes.conf.cpu().numpy(),
                boxes.cls.cpu().numpy(),
            ):
                img_dets.append((int(cls_id), float(c), tuple(float(v) for v in xyxy)))
        pt_dets_all.append(img_dets)

    # Detection output consistency check
    total_pt_boxes = sum(len(d) for d in pt_dets_all)
    total_onnx_boxes = sum(len(d) for d in onnx_dets_all)
    matched_iou_sum = 0.0
    matched_count = 0
    for pt_list, onnx_list in zip(pt_dets_all, onnx_dets_all):
        for cid, _, pt_box in pt_list:
            same_cls = [d for d in onnx_list if d.class_id == cid]
            if not same_cls:
                continue
            best_iou = max(compute_iou(pt_box, d.bbox_xyxy) for d in same_cls)
            if best_iou >= 0.5:
                matched_iou_sum += best_iou
                matched_count += 1

    return {
        "config": {
            "num_images": len(loaded_imgs),
            "warmup_iterations": warmup,
            "imgsz": imgsz,
            "conf_threshold": conf,
            "iou_threshold": iou,
            "device": "cpu",
        },
        "model_sizes_mb": {
            "pytorch_pt": round(pt_path.stat().st_size / (1024 * 1024), 3),
            "onnx": round(onnx_path.stat().st_size / (1024 * 1024), 3),
        },
        "pytorch_cpu": {
            "end_to_end": summarize_latencies(pt_e2e_ms),
            "model_only": summarize_latencies(pt_model_ms),
        },
        "onnx_runtime_cpu": {
            "end_to_end": summarize_latencies(onnx_e2e_ms),
            "model_only": summarize_latencies(onnx_model_ms),
        },
        "consistency": {
            "pytorch_total_detections": total_pt_boxes,
            "onnx_total_detections": total_onnx_boxes,
            "matched_detections_iou_ge_0_5": matched_count,
            "mean_matched_iou": round(matched_iou_sum / matched_count, 4)
            if matched_count
            else 0.0,
        },
    }


def main(argv: Optional[list[str]] = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--pt", type=Path, default=Path("ml/models/best.pt"))
    parser.add_argument("--onnx", type=Path, default=Path("ml/models/best.onnx"))
    parser.add_argument(
        "--image-dir",
        type=Path,
        default=Path("data/construction-ppe/construction-ppe/images/val"),
    )
    parser.add_argument("--num-images", type=int, default=50)
    parser.add_argument("--warmup", type=int, default=5)
    parser.add_argument("--imgsz", type=int, default=640)
    parser.add_argument("--conf", type=float, default=0.25)
    parser.add_argument("--iou", type=float, default=0.45)
    parser.add_argument(
        "--output", type=Path, default=Path("ml/reports/benchmark_report.json")
    )
    args = parser.parse_args(argv)

    report = benchmark(
        pt_path=args.pt,
        onnx_path=args.onnx,
        image_dir=args.image_dir,
        num_images=args.num_images,
        warmup=args.warmup,
        imgsz=args.imgsz,
        conf=args.conf,
        iou=args.iou,
    )
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(json.dumps(report, indent=2), encoding="utf-8")
    print(json.dumps(report, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
