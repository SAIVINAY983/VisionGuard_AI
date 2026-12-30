# VisionGuard AI — API Reference

## 1. FastAPI Inference Service (`http://localhost:8000`)

| Method | Path | Description |
| --- | --- | --- |
| `GET` | `/health` | Liveness probe |
| `GET` | `/ready` | Readiness probe (verifies model loaded & warmed) |
| `GET` | `/model/info` | Loaded backend (`onnx`/`pytorch`), model path, thresholds, 12 classes |
| `GET` | `/metrics` | Cumulative counts, mean/P95 latency, estimated FPS, queue depth, Kafka stats |
| `POST` | `/predict/image` | Multipart `file` + `source_id`; optional `conf_threshold`, `iou_threshold`, `include_annotated` |
| `POST` | `/predict/video` | Multipart `file` + `source_id`; async bounded queue (`202 Accepted` with `job_id`, `429` on backpressure) |
| `GET` | `/jobs/{job_id}` | Poll async video job status (`QUEUED`, `PROCESSING`, `COMPLETED`, `FAILED`) |
| `GET` | `/model/profiles` | List `performance`, `balanced`, and `accuracy` profiles with availability & SHA-256 checksums |
| `POST` | `/model/switch` | Load, warm up, and atomically swap active model (`409` if video jobs are active) |
| `POST` | `/model/rollback` | Atomically roll back to the previous or fallback model |
| `GET` | `/evidence/{filename}` | Serve evidence snapshot (HS256 JWT required when `EVIDENCE_AUTH_REQUIRED=true`) |
| `GET` | `/evidence/clips/{filename}` | Serve rolling evidence MP4 clip (HS256 JWT required when `EVIDENCE_AUTH_REQUIRED=true`) |

## 2. NestJS API Gateway (`http://localhost:3001/api`)

| Method | Path | Description |
| --- | --- | --- |
| `GET` | `/api/health` | Gateway & PostgreSQL health check |
| `GET` | `/api/system/status` | PostgreSQL, Kafka consumer, and Inference Service status |
| `GET` | `/api/violations` | Paginated violations (`page`, `limit`, `status`, `violation_class`, `source_id`) |
| `GET` | `/api/violations/:id` | Single violation detail + `violation_status_history` |
| `PATCH` | `/api/violations/:id/status` | Transition status (`OPEN`, `ACKNOWLEDGED`, `RESOLVED`) with `changed_by` and `note` |
| `GET` | `/api/analytics/summary` | Total detections, mean inference ms, violations by status & class, active sources |
| `GET` | `/api/analytics/trends` | Hourly violation counts (`?hours=24`, max `168`) |
| `GET` | `/api/models/profiles` | Proxy inference model profiles & availability |
| `POST` | `/api/models/switch` | (`ADMIN`) Switch active model profile and record `model.switched` audit log |
| `POST` | `/api/models/rollback` | (`ADMIN`) Roll back active model and record `model.rollback` audit log |
| `GET` | `/api/demo/status` | Demo mode state, labelled demo accounts (when `DEMO_MODE=true`), and seeded counts |
| `POST` | `/api/demo/reset` | (`ADMIN`) Reset isolated `[SIMULATED]` / `[DEMO_SEEDED]` demo environment and record `demo.reset` audit log |

## 3. WebSocket Events (`ws://localhost:3001/ws`, Socket.IO)

- `violation.created` — Emitted when a new `safety_violations` row is persisted
- `violation.updated` — Emitted when a violation status is updated via `PATCH /api/violations/:id/status`
