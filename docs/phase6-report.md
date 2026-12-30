# Phase 6 Report: Model Improvement, Independent Evaluation & Production Reliability

## 1. Preserved Baseline & Model Manifest

- Preserved working baseline under `ml/models/v1_yolo11n_25ep/` (`best.pt` `5.23 MB`, `best.onnx` `10.10 MB`) as the fallback model in [ml/models/manifest.json](file:///c:/Users/saivi/OneDrive/Documents/VisionGuard%20AI/ml/models/manifest.json).
- Executed [ml/notebooks/visionguard_phase6_experiments.ipynb](file:///c:/Users/saivi/OneDrive/Documents/VisionGuard%20AI/ml/notebooks/visionguard_phase6_experiments.ipynb) on free **Google Colab Tesla T4 GPU** (`15360 MiB`):
  - **Experiment A (`v2_yolo11n_60ep`)**: Fresh 60-epoch fine-tuning run from `yolo11n.pt` (`cos_lr=True`, `patience=15`, `save_period=10` — *not* checkpoint continuation from `v1_yolo11n_25ep`). Duration: `0.410 hours` (~24.6 min), GPU memory: `3.07 GB`.
  - **Experiment B (`v3_yolo11s_40ep`)**: Fresh 40-epoch transfer-learning run from `yolo11s.pt` (`cos_lr=True`, `patience=12`, `save_period=10`). Duration: `0.281 hours` (~16.9 min), GPU memory: `4.96 GB`.

---

## 2. Model Comparison (`val` Split — 200 Images, 2,961 Instances)

| Metric | `v1_yolo11n_25ep` (Baseline) | `v2_yolo11n_60ep` (**Selected**) | `v3_yolo11s_40ep` |
| --- | ---: | ---: | ---: |
| **Overall Precision** | `0.8633` | `0.8629` | **`0.8850`** |
| **Overall Recall** | `0.6799` | `0.7051` (`+2.52 pp`) | **`0.7390`** (`+5.91 pp`) |
| **mAP50** | `0.7440` | `0.7653` (`+2.13 pp`) | **`0.7956`** (`+5.16 pp`) |
| **mAP50-95** | `0.5275` | `0.5459` (`+1.84 pp`) | **`0.5805`** (`+5.30 pp`) |
| **`no_helmet` P / R / F1** | `0.892 / 0.5307 / 0.665` | `0.9032 / 0.5735 / 0.7016` | **`0.8944 / 0.6145 / 0.7285`** |
| **`no_vest` P / R / F1** | `0.924 / 0.6193 / 0.742` | `0.8720 / 0.6291 / 0.7309` | **`0.9109 / 0.6846 / 0.7817`** |

---

## 3. CPU Inference & Multi-Stream Benchmarks (`12th Gen Intel Core i5-1240P`, Docker Stack Active)

Measured with [benchmark_inference.py](file:///c:/Users/saivi/OneDrive/Documents/VisionGuard%20AI/ml/scripts/benchmark_inference.py) (`50` val images, `640x640`, `conf=0.25`, `iou=0.45`, `5` warm-up iterations, ONNX Runtime CPU `intra_op_num_threads=6, inter_op_num_threads=1, sequential, ORT_ENABLE_ALL`) and [benchmark_streams.py](file:///c:/Users/saivi/OneDrive/Documents/VisionGuard%20AI/ml/scripts/benchmark_streams.py) (`10s` per tier, `4.0 FPS` target/stream):

| Model | ONNX Size | Single-Img Mean / P95 | Single-Img FPS | 1-Stream FPS / Mean Lat | 4-Stream FPS/Stream / Mean Lat |
| --- | ---: | ---: | ---: | ---: | ---: |
| `v1_yolo11n_25ep` | `10.10 MB` | `42.60 ms` / `49.63 ms` | `23.48 FPS` | — | — |
| **`v2_yolo11n_60ep`** | `10.10 MB` | `57.24 ms` / `67.68 ms` | `17.47 FPS` | `3.9 FPS` / `44.03 ms` (`0` drops) | **`3.6 FPS`** / `84.77 ms` (`0` drops, `1105 MB` RSS) |
| `v3_yolo11s_40ep` | `36.10 MB` | `135.44 ms` / `171.71 ms` | `7.38 FPS` | `3.9 FPS` / `116.33 ms` (`0` drops) | `2.3 FPS` / `216.30 ms` (`0` drops, `1210 MB` RSS) |

### Model Selection & Freeze Rationale
- **Selected Production Model**: **`v2_yolo11n_60ep`** (`ml/models/best.pt` and `ml/models/best.onnx`, with `v1_yolo11n_25ep` preserved as fallback and `v3_yolo11s_40ep` retained in `ml/models/v3_yolo11s_40ep/`).
- **Justification**: While `v3_yolo11s_40ep` achieved the highest validation mAP50 (`0.7956`), its `135.44 ms` single-frame CPU latency (`7.38 FPS`) caused 4-stream monitoring to degrade to `2.3 FPS/stream` (`216.30 ms` mean latency, `286.72 ms` P95). **`v2_yolo11n_60ep`** improves `no_helmet` recall by `+4.28 pp` (`0.5307 → 0.5735`) and `no_vest` recall by `+0.98 pp` (`0.6193 → 0.6291`) over `v1` while sustaining `3.6 FPS/stream` across 4 concurrent streams with `0` dropped frames.
- **Verification**: All `23` tests in `ml/tests` and `services/inference-service/tests` passed after promoting `v2_yolo11n_60ep` (`pytest` `3.24s`).

---

## 4. Confidence Threshold Calibration (`val` Split Only)

Measured with [calibrate_thresholds.py](file:///c:/Users/saivi/OneDrive/Documents/VisionGuard%20AI/ml/scripts/calibrate_thresholds.py) across `200` validation images (full data in [threshold_calibration_val.json](file:///c:/Users/saivi/OneDrive/Documents/VisionGuard%20AI/ml/reports/threshold_calibration_val.json)):

| Threshold | `no_helmet` P / R / F1 | `no_vest` P / R / F1 |
| ---: | --- | --- |
| `0.15` | `0.769 / 0.575 / 0.658` | `0.899 / 0.615 / 0.731` |
| `0.20` | `0.821 / 0.564 / 0.669` | `0.909 / 0.615 / 0.734` |
| **`0.25`** | **`0.840 / 0.559 / 0.671`** | **`0.930 / 0.615 / 0.741`** |
| `0.30` | `0.861 / 0.553 / 0.673` | `0.939 / 0.592 / 0.726` |
| `0.35` | `0.906 / 0.542 / 0.678` | `0.939 / 0.592 / 0.726` |

- **Selected & Frozen Threshold**: `0.25` balances improved recall (`0.559` `no_helmet`, `0.615` `no_vest` peak F1 `0.741`) with high precision (`0.840` / `0.930`), frozen prior to external evaluation.

---

## 5. ONNX Dynamic INT8 Quantization Experiment

Measured with [quantize_onnx.py](file:///c:/Users/saivi/OneDrive/Documents/VisionGuard%20AI/ml/scripts/quantize_onnx.py) on **12th Gen Intel Core i5-1240P** (`50` val images, `5` warm-up, [quantization_benchmark.json](file:///c:/Users/saivi/OneDrive/Documents/VisionGuard%20AI/ml/reports/quantization_benchmark.json)):

| Model | File Size | E2E Mean Latency | E2E P95 | FPS | Total Detections |
| --- | ---: | ---: | ---: | ---: | ---: |
| **FP32 ONNX (`best.onnx`)** | `10.10 MB` | **`47.53 ms`** | **`59.78 ms`** | **`21.04 FPS`** | `727` |
| Dynamic INT8 (`best_int8.onnx`) | `2.81 MB` | `108.08 ms` | `211.33 ms` | `9.25 FPS` | `715` |

- **Decision**: Dynamic INT8 reduced file size by `3.6x` but was **`2.27x` slower** on i5-1240P CPU due to per-tensor activation quantization overhead; therefore **FP32 ONNX (`best.onnx`)** remains the production inference model.

---

## 6. Security & Reliability Audit

- **Path Traversal** (`services/inference-service/app/main.py`): Hardened `/evidence/{filename}` and `/evidence/clips/{filename}` with `.resolve().is_relative_to(base)`.
- **SSRF Protection** (`services/inference-service/app/stream_manager.py`): Blocked `169.254.169.254`, `metadata.google.internal`, `localhost`, `127.0.0.1`, `0.0.0.0`, `::1`, and non-RTSP schemes; credentials redacted via `sanitize_uri`.
- **RBAC & Audit Immutability** (`services/api-gateway/`): `JwtAuthGuard` + `@Roles(...)` enforced on all mutation, user, audit-log, and annotation-export routes; `audit_logs` has zero `UPDATE`/`DELETE` endpoints; all SQL queries parameterized.
- **Clean-Clone & Licensing**: Verified `git clone --depth 1` into isolated temp directory (`.env.example`, Compose, NestJS, React, zero model binaries in Git); added [acquire_models.py](file:///c:/Users/saivi/OneDrive/Documents/VisionGuard%20AI/ml/scripts/acquire_models.py).

---

## 7. Independent External Dataset & Human Annotation Checkpoint

- **25 Independent Wikimedia Commons Images** (`data/external-test/images/ext_001`–`ext_025`, `CC0` / `PD` / `CC-BY` / `CC-BY-SA`, zero SHA-256 or dHash overlap against `train`/`val`) are queued in VisionGuard **Annotation Studio** (`http://localhost:5173/annotation-studio`) with draft predictions from `v1_yolo11n_25ep`.
- **Remaining Human Checkpoint**: Review, correct, and **Approve** the 25 queued images in `/annotation-studio` (sign in as `officer@visionguard.local`), export YOLO labels to `data/external-test/labels/`, and run `.\.venv\Scripts\python.exe ml/scripts/evaluate_external.py` against the frozen `v2_yolo11n_60ep` model (and `v1_yolo11n_25ep` baseline).
