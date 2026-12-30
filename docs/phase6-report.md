# Phase 6 Report: Model Improvement, Independent Evaluation & Production Reliability

## 1. Preserved Baseline & Model Manifest

- Preserved working baseline under `ml/models/v1_yolo11n_25ep/` (`best.pt` `5.23 MB`, `best.onnx` `10.10 MB`) and created [ml/models/manifest.json](file:///c:/Users/saivi/OneDrive/Documents/VisionGuard%20AI/ml/models/manifest.json).
- Prepared [ml/notebooks/visionguard_phase6_experiments.ipynb](file:///c:/Users/saivi/OneDrive/Documents/VisionGuard%20AI/ml/notebooks/visionguard_phase6_experiments.ipynb) for Colab T4 GPU **Experiment A (`v2_yolo11n_60ep`)** and **Experiment B (`v3_yolo11s_40ep`)** (awaiting optional GPU execution).

---

## 2. Confidence Threshold Calibration (`val` Split Only)

Measured with [calibrate_thresholds.py](file:///c:/Users/saivi/OneDrive/Documents/VisionGuard%20AI/ml/scripts/calibrate_thresholds.py) across `200` validation images (full data in [threshold_calibration_val.json](file:///c:/Users/saivi/OneDrive/Documents/VisionGuard%20AI/ml/reports/threshold_calibration_val.json)):

| Threshold | `no_helmet` P / R / F1 | `no_vest` P / R / F1 |
| ---: | --- | --- |
| `0.15` | `0.769 / 0.575 / 0.658` | `0.899 / 0.615 / 0.731` |
| `0.20` | `0.821 / 0.564 / 0.669` | `0.909 / 0.615 / 0.734` |
| **`0.25`** | **`0.840 / 0.559 / 0.671`** | **`0.930 / 0.615 / 0.741`** |
| `0.30` | `0.861 / 0.553 / 0.673` | `0.939 / 0.592 / 0.726` |
| `0.35` | `0.906 / 0.542 / 0.678` | `0.939 / 0.592 / 0.726` |

- **Selected Threshold**: `0.25` balances improved recall (`0.559` `no_helmet`, `0.615` `no_vest` peak F1 `0.741`) with high precision (`0.840` / `0.930`).

---

## 3. ONNX Dynamic INT8 Quantization Experiment

Measured with [quantize_onnx.py](file:///c:/Users/saivi/OneDrive/Documents/VisionGuard%20AI/ml/scripts/quantize_onnx.py) on **12th Gen Intel Core i5-1240P** (`50` val images, `5` warm-up, [quantization_benchmark.json](file:///c:/Users/saivi/OneDrive/Documents/VisionGuard%20AI/ml/reports/quantization_benchmark.json)):

| Model | File Size | E2E Mean Latency | E2E P95 | FPS | Total Detections |
| --- | ---: | ---: | ---: | ---: | ---: |
| **FP32 ONNX (`best.onnx`)** | `10.10 MB` | **`47.53 ms`** | **`59.78 ms`** | **`21.04 FPS`** | `727` |
| Dynamic INT8 (`best_int8.onnx`) | `2.81 MB` | `108.08 ms` | `211.33 ms` | `9.25 FPS` | `715` |

- **Decision**: Dynamic INT8 reduced file size by `3.6x` but was **`2.27x` slower** on i5-1240P CPU due to per-tensor activation quantization overhead; therefore **FP32 ONNX (`best.onnx`)** remains the production inference model.

---

## 4. Security & Reliability Audit

- **Path Traversal** (`services/inference-service/app/main.py`): Hardened `/evidence/{filename}` and `/evidence/clips/{filename}` with `.resolve().is_relative_to(base)`.
- **SSRF Protection** (`services/inference-service/app/stream_manager.py`): Blocked `169.254.169.254`, `metadata.google.internal`, `localhost`, `127.0.0.1`, `0.0.0.0`, `::1`, and non-RTSP schemes; credentials redacted via `sanitize_uri`.
- **RBAC & Audit Immutability** (`services/api-gateway/`): `JwtAuthGuard` + `@Roles(...)` enforced on all mutation, user, audit-log, and annotation-export routes; `audit_logs` has zero `UPDATE`/`DELETE` endpoints; all SQL queries parameterized.
- **Clean-Clone & Licensing**: Verified `git clone --depth 1` into isolated temp directory (`.env.example`, Compose, NestJS, React, zero model binaries in Git); added [acquire_models.py](file:///c:/Users/saivi/OneDrive/Documents/VisionGuard%20AI/ml/scripts/acquire_models.py).

---

## 5. Independent External Dataset & Pending Human Checkpoints

- **25 Independent Wikimedia Commons Images** (`data/external-test/images/ext_001`–`ext_025`, `CC0` / `PD` / `CC-BY` / `CC-BY-SA`, zero SHA-256 or dHash overlap against `train`/`val`) have been queued into VisionGuard **Annotation Studio** (`http://localhost:5173/annotation-studio`) with draft predictions from `v1_yolo11n_25ep`.
- **Manual Checkpoints Remaining**:
  1. Review, correct, and **Approve** the 25 queued images in `/annotation-studio` (sign in as `officer@visionguard.local`), export YOLO labels to `data/external-test/labels/`, and run `.\.venv\Scripts\python.exe ml/scripts/evaluate_external.py`.
  2. *(Optional)* Run [visionguard_phase6_experiments.ipynb](file:///c:/Users/saivi/OneDrive/Documents/VisionGuard%20AI/ml/notebooks/visionguard_phase6_experiments.ipynb) on Colab T4 GPU to compare `v2_yolo11n_60ep` and `v3_yolo11s_40ep` against `v1_yolo11n_25ep`.
