# VisionGuard AI — System Architecture

## 1. Event-Driven Microservices Overview

```mermaid
flowchart LR
    Client["Client / Camera Upload"] -->|HTTP Image / Video| FastAPI["FastAPI Inference Service\n(ONNX Runtime / PyTorch + OpenCV)"]
    FastAPI -->|Temporal Confirm + Cooldown| ViolDet["ViolationDetector\n(no_helmet, no_vest)"]
    FastAPI -->|visionguard.detections| Kafka["Apache Kafka (KRaft)\n4 Topics"]
    ViolDet -->|visionguard.violations| Kafka
    FastAPI -->|visionguard.system-events| Kafka
    Kafka -->|Consumer Group| NestJS["NestJS API Gateway"]
    NestJS -->|Failed/Invalid Events| DLQ["visionguard.dead-letter"]
    NestJS -->|Idempotent Upserts| PG["PostgreSQL 16"]
    NestJS -->|Socket.IO /ws| WS["WebSocket Clients"]
```

## 2. Inference Engine & Optimization

- **Unified Interface**: `BasePPEInferenceEngine` ([ml/inference/base.py](file:///c:/Users/saivi/OneDrive/Documents/VisionGuard%20AI/ml/inference/base.py)) with `PPEInferenceEngine` (ONNX Runtime) and `PyTorchInferenceEngine` (Ultralytics), selected via `INFERENCE_BACKEND=onnx|pytorch` in [ml/inference/factory.py](file:///c:/Users/saivi/OneDrive/Documents/VisionGuard%20AI/ml/inference/factory.py).
- **CPU Optimization (12th Gen Intel Core i5-1240P, 50 val images, 5 warm-up)**:
  - Un-tuned ONNX Runtime baseline: `172.28 ms` e2e (`5.80 FPS`)
  - PyTorch CPU (warmed): `41.83 ms` e2e (`23.91 FPS`)
  - **Optimized ONNX Runtime** (`intra_op_num_threads=6`, `inter_op_num_threads=1`, `ORT_SEQUENTIAL`, `ORT_ENABLE_ALL`): **`33.58 ms` e2e (`29.78 FPS`)**, model-only **`29.37 ms` (`34.05 FPS`)**, mean matched IoU **`0.9461`**.

## 3. Violation Detection & Limitations

- Primary alert classes: `no_helmet` and `no_vest`. All 12 classes remain in `detections` for visualization.
- **Temporal Confirmation & Deduplication**: Video streams require `>= 2` consecutive detections (matched by class + IoU ≥ `0.35`) before emitting an alert, followed by a `30s` per-track cooldown to prevent frame-by-frame spam.
- **No Raw-Count Compliance Inference**: Compliance is never inferred from `len(Person) - len(helmet)` due to occlusion and distant workers.
- **Model Recall Limitations**: On the `val` split, `no_helmet` recall is `0.5307` (`AP50=0.6153`) and `no_vest` recall is `0.6193` (`AP50=0.7158`). False negatives can occur for small/distant or partially occluded workers.

## 4. Kafka & PostgreSQL Guarantees

- **Delivery Semantics**: At-least-once delivery (`acks=all`, `enable.idempotence=true` on producer; manual retry + DLQ on consumer) paired with **idempotent PostgreSQL writes** (`ON CONFLICT (event_id) DO NOTHING`).
- **Topics**: `visionguard.detections`, `visionguard.violations`, `visionguard.system-events`, `visionguard.dead-letter`.
- **Violation Lifecycle**: `OPEN` → `ACKNOWLEDGED` → `RESOLVED`, tracked in `violation_status_history`.
