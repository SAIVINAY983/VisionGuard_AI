"""Experiment with ONNX dynamic INT8 quantization and benchmark vs FP32 on CPU."""

from __future__ import annotations

import json
import sys
from pathlib import Path

import cv2
import numpy as np

REPO_ROOT = Path(__file__).resolve().parents[2]
if str(REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(REPO_ROOT))

from ml.inference.onnx_engine import PPEInferenceEngine


def main() -> int:
    from onnxruntime.quantization import QuantType, quantize_dynamic

    fp32_path = Path("ml/models/v1_yolo11n_25ep/best.onnx")
    int8_path = Path("ml/models/v1_yolo11n_25ep/best_int8.onnx")

    quantize_dynamic(
        model_input=str(fp32_path),
        model_output=str(int8_path),
        weight_type=QuantType.QUInt8,
    )

    val_imgs = sorted(Path("data/construction-ppe/construction-ppe/images/val").glob("*.jpg"))[:50]
    loaded = [cv2.imread(str(p)) for p in val_imgs]

    results = {}
    for label, mpath in (("fp32_onnx", fp32_path), ("int8_dynamic_onnx", int8_path)):
        eng = PPEInferenceEngine(
            mpath, conf_threshold=0.25, iou_threshold=0.45, intra_op_num_threads=6, inter_op_num_threads=1
        )
        for im in loaded[:5]:
            eng.predict_image(im)

        e2e, mod, det_cnt = [], [], 0
        for im in loaded:
            r = eng.predict_image(im)
            e2e.append(r.total_ms)
            mod.append(r.inference_ms)
            det_cnt += len(r.detections)

        arr_e = np.asarray(e2e)
        arr_m = np.asarray(mod)
        mean_e = float(np.mean(arr_e))
        results[label] = {
            "size_mb": round(mpath.stat().st_size / (1024 * 1024), 3),
            "e2e_mean_ms": round(mean_e, 3),
            "e2e_p95_ms": round(float(np.percentile(arr_e, 95)), 3),
            "model_mean_ms": round(float(np.mean(arr_m)), 3),
            "fps": round(1000.0 / mean_e, 2),
            "total_detections": det_cnt,
        }
        print(f"{label}: {json.dumps(results[label])}")

    out = Path("ml/reports/quantization_benchmark.json")
    out.write_text(json.dumps(results, indent=2), encoding="utf-8")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
