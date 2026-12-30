"""Benchmark ONNX Runtime CPU session options to find the fastest verified config."""

from __future__ import annotations

import argparse
import json
import sys
import time
from pathlib import Path
from typing import Any, Optional

import cv2
import numpy as np
import onnxruntime as ort

PROJECT_ROOT = Path(__file__).resolve().parents[2]
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))

from ml.inference.onnx_engine import DEFAULT_CLASS_NAMES, letterbox


def run_config(
    model_path: Path,
    images: list[np.ndarray],
    intra_threads: int,
    inter_threads: int,
    exec_mode: str,
    opt_level: str,
    warmup: int = 5,
) -> dict[str, Any]:
    """Benchmark one ONNX Runtime SessionOptions configuration."""
    opts = ort.SessionOptions()
    opts.intra_op_num_threads = intra_threads
    opts.inter_op_num_threads = inter_threads
    opts.execution_mode = (
        ort.ExecutionMode.ORT_PARALLEL
        if exec_mode == "parallel"
        else ort.ExecutionMode.ORT_SEQUENTIAL
    )
    opt_map = {
        "all": ort.GraphOptimizationLevel.ORT_ENABLE_ALL,
        "extended": ort.GraphOptimizationLevel.ORT_ENABLE_EXTENDED,
        "basic": ort.GraphOptimizationLevel.ORT_ENABLE_BASIC,
    }
    opts.graph_optimization_level = opt_map[opt_level]

    session = ort.InferenceSession(
        str(model_path), sess_options=opts, providers=["CPUExecutionProvider"]
    )
    input_name = session.get_inputs()[0].name
    output_names = [o.name for o in session.get_outputs()]

    def _preprocess(bgr: np.ndarray) -> np.ndarray:
        padded, _, _ = letterbox(bgr, (640, 640))
        rgb = cv2.cvtColor(padded, cv2.COLOR_BGR2RGB)
        chw = np.transpose(rgb, (2, 0, 1)).astype(np.float32) / 255.0
        return np.ascontiguousarray(chw[np.newaxis, ...])

    # Warm-up with session reuse
    for im in images[:warmup]:
        tensor = _preprocess(im)
        session.run(output_names, {input_name: tensor})

    model_ms: list[float] = []
    e2e_ms: list[float] = []
    for im in images:
        t0 = time.perf_counter()
        tensor = _preprocess(im)
        t1 = time.perf_counter()
        _ = session.run(output_names, {input_name: tensor})
        t2 = time.perf_counter()
        model_ms.append((t2 - t1) * 1000.0)
        e2e_ms.append((t2 - t0) * 1000.0)

    arr_m = np.asarray(model_ms)
    arr_e = np.asarray(e2e_ms)
    mean_e = float(np.mean(arr_e))
    return {
        "intra_op_num_threads": intra_threads,
        "inter_op_num_threads": inter_threads,
        "execution_mode": exec_mode,
        "graph_optimization": opt_level,
        "model_only": {
            "mean_ms": round(float(np.mean(arr_m)), 3),
            "median_ms": round(float(np.median(arr_m)), 3),
            "p95_ms": round(float(np.percentile(arr_m, 95)), 3),
        },
        "end_to_end": {
            "mean_ms": round(mean_e, 3),
            "median_ms": round(float(np.median(arr_e)), 3),
            "p95_ms": round(float(np.percentile(arr_e, 95)), 3),
            "fps": round(1000.0 / mean_e, 2) if mean_e > 0 else 0.0,
        },
    }


def main(argv: Optional[list[str]] = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--onnx", type=Path, default=Path("ml/models/best.onnx"))
    parser.add_argument(
        "--image-dir",
        type=Path,
        default=Path("data/construction-ppe/construction-ppe/images/val"),
    )
    parser.add_argument("--num-images", type=int, default=30)
    parser.add_argument("--warmup", type=int, default=5)
    parser.add_argument(
        "--output", type=Path, default=Path("ml/reports/onnx_optimization_report.json")
    )
    args = parser.parse_args(argv)

    img_paths = sorted(args.image_dir.glob("*.jpg"))[: args.num_images]
    images = [cv2.imread(str(p)) for p in img_paths]
    images = [im for im in images if im is not None]
    if not images:
        raise FileNotFoundError(f"No images found in {args.image_dir}")

    configs: list[tuple[int, int, str, str]] = [
        # Vary intra_op_num_threads with sequential execution & full graph opt
        (1, 1, "sequential", "all"),
        (2, 1, "sequential", "all"),
        (4, 1, "sequential", "all"),
        (6, 1, "sequential", "all"),
        (8, 1, "sequential", "all"),
        # Parallel execution + inter_op tuning
        (4, 2, "parallel", "all"),
        (6, 2, "parallel", "all"),
        # Graph optimization level comparison at 4 threads
        (4, 1, "sequential", "extended"),
        (4, 1, "sequential", "basic"),
    ]

    results = []
    for intra, inter, mode, opt in configs:
        res = run_config(
            args.onnx,
            images,
            intra_threads=intra,
            inter_threads=inter,
            exec_mode=mode,
            opt_level=opt,
            warmup=args.warmup,
        )
        results.append(res)
        print(
            f"intra={intra} inter={inter} mode={mode:10s} opt={opt:8s} -> "
            f"e2e_mean={res['end_to_end']['mean_ms']:.2f}ms "
            f"model_mean={res['model_only']['mean_ms']:.2f}ms "
            f"({res['end_to_end']['fps']:.2f} FPS)"
        )

    best = min(results, key=lambda r: r["end_to_end"]["mean_ms"])
    report = {
        "num_images": len(images),
        "warmup": args.warmup,
        "best_config": best,
        "all_results": results,
    }
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(json.dumps(report, indent=2), encoding="utf-8")
    print(f"\nFastest ONNX config: {json.dumps(best, indent=2)}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
