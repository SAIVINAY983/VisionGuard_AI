# Phase 3 Report: Inference Optimization & Event-Driven Microservices

## 1. Inference Optimization (3.1)

Benchmarked on **12th Gen Intel Core i5-1240P** (`imgsz=640`, `conf=0.25`, `iou=0.45`, `5` warm-up iterations, session reuse):

| Configuration | Model-Only Mean | End-to-End Mean | End-to-End FPS | Report |
| --- | ---: | ---: | ---: | --- |
| ONNX Runtime Baseline (default threads, 50 imgs) | `162.10 ms` | `172.28 ms` | `5.80 FPS` | [benchmark_report.json](file:///c:/Users/saivi/OneDrive/Documents/VisionGuard%20AI/ml/reports/benchmark_report.json) |
| PyTorch CPU (warmed, 50 imgs) | `38.92 ms` | `41.83 ms` | `23.91 FPS` | [benchmark_report.json](file:///c:/Users/saivi/OneDrive/Documents/VisionGuard%20AI/ml/reports/benchmark_report.json) |
| **ONNX Runtime (`intra=6, inter=1, sequential, ORT_ENABLE_ALL`, 50 imgs)** | **`29.37 ms`** | **`33.58 ms`** | **`29.78 FPS`** | [benchmark_report.json](file:///c:/Users/saivi/OneDrive/Documents/VisionGuard%20AI/ml/reports/benchmark_report.json) |

- **Thread Sweep Findings** ([onnx_optimization_report.json](file:///c:/Users/saivi/OneDrive/Documents/VisionGuard%20AI/ml/reports/onnx_optimization_report.json), 30 imgs): `intra_op_num_threads=6` (`32.32 ms`) outperformed `1` (`82.30 ms`), `2` (`49.01 ms`), `4` (`34.77 ms`), and `8` (`35.43 ms`, hybrid P/E-core contention), and `ORT_SEQUENTIAL` outperformed `ORT_PARALLEL` (`36.13 ms`).
- **Unified Interface**: Implemented `BasePPEInferenceEngine` ([ml/inference/base.py](file:///c:/Users/saivi/OneDrive/Documents/VisionGuard%20AI/ml/inference/base.py)), `PPEInferenceEngine` ([ml/inference/onnx_engine.py](file:///c:/Users/saivi/OneDrive/Documents/VisionGuard%20AI/ml/inference/onnx_engine.py)), `PyTorchInferenceEngine` ([ml/inference/pytorch_engine.py](file:///c:/Users/saivi/OneDrive/Documents/VisionGuard%20AI/ml/inference/pytorch_engine.py)), and `create_inference_engine()` ([ml/inference/factory.py](file:///c:/Users/saivi/OneDrive/Documents/VisionGuard%20AI/ml/inference/factory.py)) selectable via `INFERENCE_BACKEND=onnx|pytorch`.

---

## 2. Microservices & Infrastructure Implemented (3.2–3.7)

- **FastAPI Inference Service** (`services/inference-service/`):
  - Lifespan startup model loading & warm-up, structured JSON logging, upload size limits, temp file cleanup
  - Bounded `asyncio.Queue(maxsize=8)` + `ThreadPoolExecutor` for non-blocking async video inference with `frame_stride` sampling
  - Endpoints: `GET /health`, `GET /ready`, `GET /model/info`, `GET /metrics`, `POST /predict/image`, `POST /predict/video`, `GET /jobs/{job_id}`
- **Violation Detection** ([violation_detector.py](file:///c:/Users/saivi/OneDrive/Documents/VisionGuard%20AI/services/inference-service/app/violation_detector.py)):
  - Primary alert classes: `no_helmet`, `no_vest`; all 12 classes preserved for visualization
  - Temporal confirmation (`>= 2` consecutive detections in video), spatial IoU deduplication (`0.35`), `30s` cooldown, UUID `event_id`, annotated evidence images, and no raw-count compliance inference
- **Apache Kafka (KRaft)** & **NestJS API Gateway** (`services/api-gateway/`):
  - Topics: `visionguard.detections`, `visionguard.violations`, `visionguard.system-events`, `visionguard.dead-letter`
  - Python `confluent-kafka` producer with retries, graceful shutdown, and DLQ fallback
  - NestJS modular architecture (`DatabaseModule`, `DetectionModule`, `ViolationModule`, `AnalyticsModule`, `KafkaModule`, `HealthModule`, `WebsocketModule`)
  - PostgreSQL schema ([001_init.sql](file:///c:/Users/saivi/OneDrive/Documents/VisionGuard%20AI/services/api-gateway/migrations/001_init.sql)) with `video_sources`, `inference_jobs`, `detection_events`, `safety_violations` (`OPEN` / `ACKNOWLEDGED` / `RESOLVED`), `violation_status_history`, and idempotent `ON CONFLICT (event_id) DO NOTHING` writes
  - Socket.IO WebSocket gateway (`/ws`) emitting `violation.created` and `violation.updated`
- **Docker Compose** ([docker-compose.yml](file:///c:/Users/saivi/OneDrive/Documents/VisionGuard%20AI/infra/docker/docker-compose.yml)):
  - Linux containers for `postgres`, `kafka` (KRaft), `kafka-init`, `inference-service` (mounts `ml/models:/app/models:ro`), and `api-gateway`, tuned for 16 GB RAM host

---

## 3. Verified Tests (3.8)

- **ML Unit & Real-Model Integration Tests** (`.\.venv\Scripts\python.exe -m pytest ml/tests -v`): **8/8 passed** (`0.78s`)
- **FastAPI & ViolationDetector Tests** (`.\.venv\Scripts\python.exe -m pytest services/inference-service/tests -v`): **3/3 passed** (`4.86s`, using real `ml/models/best.onnx`)
- **NestJS Build & Unit Tests** (`npm run build && npm test` in `services/api-gateway`): **Build succeeded; 2/2 Jest suites passed** (`6.83s`, covering violation idempotency and Kafka schema/DLQ handling)

---

## 4. Live Docker Compose Integration & E2E Verification

- **Docker Engine**: Docker Desktop `29.5.2` (Linux containers, `7.60 GiB` VM RAM)
- **Port Conflict Resolution**: Host port `8000` was occupied by an unrelated container (`gatevault-backend`); remapped `visionguard-inference` host port to `${INFERENCE_HOST_PORT:-8001}:8000` without disturbing unrelated containers.
- **Kafka Topics Verified**: `visionguard.detections`, `visionguard.violations`, `visionguard.system-events`, `visionguard.dead-letter`.
- **Live E2E Pipeline (`e2e_pipeline_test.py`)**: **PASSED**
  - Image inference (`16` detections, `3` violations, `139.45 ms`) → Kafka → NestJS → PostgreSQL persistence (`3` rows)
  - Status workflow (`OPEN` → `ACKNOWLEDGED` → `RESOLVED`) with `3`-entry `violation_status_history`
  - Async video job (`2` sampled frames, `33` detections, `3` violations, `mean_inference_ms=79.2 ms`)
  - Analytics `/api/analytics/summary` and `/api/analytics/trends` verified
- **WebSocket & Cooldown Deduplication (`verify_ws_and_dedup.py`)**: **PASSED**
  - Socket.IO `/ws` received `3` `violation.created` events and `1` `violation.updated` event in real time
  - 8-frame identical video (`frame_stride=1`, `135` detections) emitted only `3` violation alerts (`30s` cooldown suppressed redundant per-frame alerts)
- **Restart Recovery & Graceful Shutdown**: Restarted `inference-service` and `api-gateway`; NestJS consumer rejoined `visionguard-api-consumer` (`~25.8s` rebalance), consumed `service.started`, and retained all `12` detection events and `12` safety violations in PostgreSQL (`10` `OPEN`, `1` `ACKNOWLEDGED`, `1` `RESOLVED`).
- **Container Resource Usage (`docker stats --no-stream`)**:
  - `visionguard-postgres`: `43.14 MiB / 512 MiB` (`0.02%` CPU)
  - `visionguard-kafka`: `392.8 MiB / 1 GiB` (`38.36%` RAM)
  - `visionguard-inference`: `195.5 MiB / 2 GiB` (`0.21%` CPU)
  - `visionguard-api-gateway`: `43.9 MiB / 1 GiB` (`10.57%` CPU)
  - Total stack memory: **~675 MiB**
