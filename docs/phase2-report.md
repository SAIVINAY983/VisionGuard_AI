# Phase 2 Report: Model Training, Evaluation & Inference Optimization

## 1. Training Configuration & Execution (Google Colab T4 GPU)

- **Notebook**: [ml/notebooks/visionguard_ppe_training.ipynb](file:///c:/Users/saivi/OneDrive/Documents/VisionGuard%20AI/ml/notebooks/visionguard_ppe_training.ipynb)
- **Hardware**: Google Colab Free Tier **Tesla T4 GPU** (15,360 MiB VRAM, CUDA 13.0, PyTorch `2.14.1+cu130`)
- **Base Model**: `yolo11n.pt` (101 layers, 2,599,724 parameters, 6.5 GFLOPs)
- **Hyperparameters**: `epochs=25`, `imgsz=640`, `batch=16`, `seed=42`, `deterministic=True`, `patience=10`, `save_period=5`
- **Augmentations**: `fliplr=0.5`, `flipud=0.0`, `mosaic=1.0`, `close_mosaic=10`
- **Execution Result**: Completed all `25` epochs in `0.178 hours` (~10m 41s) with `3.07 GB` peak GPU memory.
- **Storage Fallback**: Google Drive mounting failed in Colab with `MessageError: Error: credential propagation was unsuccessful`; resolved via automatic fallback to `/content/VisionGuard_AI/runs` and artifact bundling (`visionguard_phase2_artifacts.zip`).

---

## 2. Validation Evaluation Results (`val` Split — 200 Images, 2,961 Instances)

> **Important**: These metrics are measured on the `val` split (`200` images) and are **not** independent external test metrics.

### Overall Metrics
- **Precision**: `0.8633`
- **Recall**: `0.6799`
- **mAP50**: `0.7440`
- **mAP50-95**: `0.5275`

### Per-Class Performance

| Class | Precision | Recall | AP50 | AP50-95 | Notes |
| --- | ---: | ---: | ---: | ---: | --- |
| `helmet` | 0.9131 | 0.7509 | 0.8246 | 0.6232 | Strong compliant PPE |
| `gloves` | 0.8649 | 0.7270 | 0.8012 | 0.5973 | — |
| `vest` | 0.9467 | 0.8735 | 0.9101 | 0.7046 | — |
| `boots` | 0.8663 | 0.6528 | 0.7487 | 0.5702 | — |
| `goggles` | 0.9043 | 0.9496 | 0.9441 | 0.6083 | — |
| `Person` | 0.9246 | 0.8753 | 0.9279 | 0.7648 | Highest AP50-95 |
| **`no_helmet`** | **0.8654** | **0.5307** | **0.6153** | **0.3792** | High precision, moderate recall (small/distant heads) |
| `no_goggle` | 0.5484 | 0.2073 | 0.2789 | 0.0831 | Minority class (2.33%) + very small eye region |
| `no_gloves` | 0.9042 | 0.5567 | 0.6378 | 0.3925 | — |
| `no_boots` | 0.9164 | 0.6348 | 0.7385 | 0.5668 | — |
| `forklift` | 0.7956 | 0.7808 | 0.7848 | 0.5719 | — |
| **`no_vest`** | **0.9096** | **0.6193** | **0.7158** | **0.4683** | High precision, moderate recall |

### Evaluation Artifacts
- [eval_metrics.json](file:///c:/Users/saivi/OneDrive/Documents/VisionGuard%20AI/ml/reports/eval/eval_metrics.json)
- [results.csv](file:///c:/Users/saivi/OneDrive/Documents/VisionGuard%20AI/ml/reports/eval/results.csv)
- [results.png](file:///c:/Users/saivi/OneDrive/Documents/VisionGuard%20AI/ml/reports/eval/results.png) (Training & validation loss + metric curves)
- [confusion_matrix.png](file:///c:/Users/saivi/OneDrive/Documents/VisionGuard%20AI/ml/reports/eval/confusion_matrix.png) & [confusion_matrix_normalized.png](file:///c:/Users/saivi/OneDrive/Documents/VisionGuard%20AI/ml/reports/eval/confusion_matrix_normalized.png)
- [BoxPR_curve.png](file:///c:/Users/saivi/OneDrive/Documents/VisionGuard%20AI/ml/reports/eval/BoxPR_curve.png) & [BoxF1_curve.png](file:///c:/Users/saivi/OneDrive/Documents/VisionGuard%20AI/ml/reports/eval/BoxF1_curve.png)
- Sample validation predictions: `ml/reports/eval/sample_predictions/` (6 annotated images)

---

## 3. CPU Inference Benchmark: PyTorch vs. ONNX Runtime

Measured locally on **12th Gen Intel Core i5-1240P** (`50` validation images, `5` warm-up iterations, `imgsz=640`, `conf=0.25`, `iou=0.45`, `device=cpu`):

| Metric | PyTorch CPU (`best.pt`) | ONNX Runtime CPU (`best.onnx`) |
| --- | ---: | ---: |
| **Model File Size** | `5.23 MB` | `10.10 MB` |
| **Model-Only Mean / Median / P95** | `98.40 ms` / `82.90 ms` / `89.83 ms` | `162.10 ms` / `160.55 ms` / `189.80 ms` |
| **Model-Only FPS** | `10.16 FPS` | `6.17 FPS` |
| **End-to-End Mean / Median / P95** | `103.08 ms` / `87.61 ms` / `94.63 ms` | `172.28 ms` / `169.77 ms` / `203.13 ms` |
| **End-to-End FPS** | `9.70 FPS` | `5.80 FPS` |
| **Preprocess + Postprocess Overhead** | `~4.67 ms` (mean) | `~10.18 ms` (mean) |

### Detection Output Consistency
- **PyTorch Total Detections**: `729`
- **ONNX Total Detections**: `727`
- **Matched Detections (IoU ≥ 0.5)**: `704` (`96.6%`)
- **Mean Matched IoU**: `0.9461`

### Engineering Analysis
- **Why PyTorch CPU outperformed default ONNX Runtime CPU**: PyTorch 2.16 uses oneDNN/MKL-DNN thread pools tuned for CPU, whereas default `CPUExecutionProvider` in ONNX Runtime on hybrid Intel 12th Gen P/E-core CPUs can incur thread-pool contention without `intra_op_num_threads` pinning, OpenVINO ExecutionProvider, or INT8 quantization.
- **Optimization Path for Phase 3**: Benchmark `intra_op_num_threads` tuning and INT8 dynamic/static quantization when packaging the FastAPI inference service.

---

## 4. Unit & Integration Tests

Executed `.\.venv\Scripts\python.exe -m pytest ml/tests -v`: **8/8 passed** (`4.91s`):
- 6 unit tests in [test_onnx_engine.py](file:///c:/Users/saivi/OneDrive/Documents/VisionGuard%20AI/ml/tests/test_onnx_engine.py) (letterbox aspect ratio, coordinate restoration & clamping, preprocessing tensor shape/dtype/range, confidence filtering, NMS, timing breakdown)
- 2 real-model integration tests in [test_real_model_integration.py](file:///c:/Users/saivi/OneDrive/Documents/VisionGuard%20AI/ml/tests/test_real_model_integration.py) (image inference & MP4 video inference using `ml/models/best.onnx`)

---

## 5. Limitations & Pending Items

1. **External Test Set**: Independent 20–30 image real-world test set (CVAT/LabelImg workflow documented in [annotation-and-preprocessing.md](file:///c:/Users/saivi/OneDrive/Documents/VisionGuard%20AI/docs/annotation-and-preprocessing.md)) has not yet been manually collected/annotated.
2. **Small-Object & Minority Recall**: `no_goggle` (`AP50=0.2789`, `recall=0.2073`) and `no_helmet` (`recall=0.5307`) are recall-limited after 25 epochs with `yolo11n`; longer training (50–100 epochs) or `yolo11s` is recommended if higher violation recall is required.
3. **Default ONNX CPU Latency**: Un-tuned ONNX Runtime CPU (`5.80 FPS` end-to-end) is slower than PyTorch CPU (`9.70 FPS`) on i5-1240P; thread pinning / INT8 quantization should be evaluated in Phase 3.
