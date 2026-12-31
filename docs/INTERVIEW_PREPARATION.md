# VisionGuard AI — Technical Interview Preparation

## 1. Computer Vision & Model Selection
- **Why YOLO11n (`v2_yolo11n_60ep`) over YOLO11s (`v3_yolo11s_40ep`)?**
  - `v3_yolo11s_40ep` achieved higher `val` mAP@50 (`79.56%` vs `76.53%`), but its `135.44 ms` single-image CPU latency (`7.38 FPS`) degraded 4-stream CPU monitoring to `2.3 FPS/stream` (`216.30 ms` mean latency).
  - `v2_yolo11n_60ep` improved `no_helmet` recall by `+4.28 pp` (`53.07% → 57.35%`) and `no_vest` recall by `+0.98 pp` (`61.93% → 62.91%`) over `v1_yolo11n_25ep` while sustaining `3.6 FPS/stream` across 4 concurrent streams (`84.77 ms` mean latency, `0` dropped frames) and `3.72 FPS` over a 10-minute sustained run (`2,234` frames, `0` drops, `411.5 MB` RSS).
- **Why FP32 ONNX over Dynamic INT8 ONNX?**
  - On 12th Gen Intel i5-1240P CPU, `best_int8.onnx` reduced disk size (`2.81 MB` vs `10.10 MB`), but dynamic activation quantization overhead made inference **2.27× slower** (`108.08 ms` vs `47.53 ms`).
- **Why ONNX Runtime Tuning Mattered?**
  - Un-tuned ONNX Runtime (`172.28 ms`) suffered from thread oversubscription. Tuning `intra_op_num_threads=6`, `inter_op_num_threads=1`, `ORT_SEQUENTIAL`, and `ORT_ENABLE_ALL` reduced latency to `33.58 ms` (`5.13×` speedup on idle CPU).
- **Why Not Infer Worker Compliance from Raw Counts?**
  - `len(Person) - len(helmet)` fails under occlusion, overlapping workers, and small distant objects. Instead, VisionGuard uses ByteTrack temporary track IDs (`97.56%` crowded-scene PPE association) + temporal confirmation (`>= 2` frames) + per-track `30s` cooldown.

## 2. Distributed Systems & Reliability
- **Delivery Semantics**: At-least-once delivery via Kafka (`acks=all`, `enable.idempotence=true`, retries, DLQ `visionguard.dead-letter`) paired with idempotent PostgreSQL writes (`ON CONFLICT (event_id) DO NOTHING`). We explicitly do not claim end-to-end exactly-once semantics.
- **Atomic Model Switching**: `ModelManager` keeps only one model in memory, warms up the new ONNX session on `640x640` before swapping references, blocks switches (`409 Conflict`) during active video jobs, resets ByteTrack state cleanly, and records `model.switched`/`model.rollback` in append-only `audit_logs` (no UPDATE/DELETE API endpoints).

## 3. Security Architecture
- **SSRF Defense**: `validate_source_config` resolves RTSP hostnames via `socket.getaddrinfo` and blocks loopback (`127.0.0.0/8`, `::1`, `::ffff:127.0.0.1`), link-local (`169.254.0.0/16`, `fe80::/10`), unspecified, multicast, and reserved IPv4/IPv6 ranges.
- **Authentication & Authorization**: `scrypt` password hashing, HS256 JWTs, login rate limiting (5 attempts/60s), RBAC (`ADMIN`, `SAFETY_OFFICER`, `OPERATOR`) across REST, WebSocket (`WS_AUTH_REQUIRED=true`), direct FastAPI `/model/switch` (`ADMIN`), and `/evidence/*` (`EVIDENCE_AUTH_REQUIRED=true`).
