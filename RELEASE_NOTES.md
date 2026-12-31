# VisionGuard AI v1.0.0 Release Notes

**Release Tag**: `v1.0.0`

## Highlights
- **Trained Computer Vision Models**: Three versioned YOLO11 models trained on Google Colab T4 GPU (`v1_yolo11n_25ep` Performance, `v2_yolo11n_60ep` Balanced default with `76.53%` `mAP@50`, `v3_yolo11s_40ep` Accuracy with `79.56%` `mAP@50`).
- **CPU-Optimized ONNX Runtime Engine**: Tuned `intra_op_num_threads=6`, `inter_op_num_threads=1`, `ORT_SEQUENTIAL`, `ORT_ENABLE_ALL`; FP32 ONNX retained over dynamic INT8 (`47.53 ms` vs `108.08 ms`); `v2_yolo11n_60ep` sustained `3.72 FPS` over 10 minutes (`2,234` frames, `0` drops) and `3.6 FPS/stream` across 4 concurrent streams.
- **Real-Time Event-Driven Pipeline**: FastAPI inference service + Apache Kafka (KRaft) + NestJS API Gateway + PostgreSQL 16 + Socket.IO real-time updates.
- **Enterprise Safety & HITL Features**: ByteTrack per-camera tracking, interactive polygon restricted zones, configurable safety rules, rolling evidence clip replay, forklift proximity heuristic, worker movement heatmaps, RBAC JWT auth (`ADMIN`, `SAFETY_OFFICER`, `OPERATOR`), immutable audit logs, HITL Annotation Studio with YOLO export, and shift CSV/PDF reporting.
- **Recruiter Demo & Reproducibility**: Isolated demo mode (`POST /api/demo/reset`), 8-step guided onboarding, SHA-256 verified `ml/scripts/acquire_models.py`, and parameterized `docker-compose.yml` for isolated clean-clone deployments.

## Known Limitations
- **Validation vs. External Test**: All reported model metrics are from the 200-image Construction-PPE `val` split; independent 25-image external evaluation awaits human review in `/annotation-studio`.
- **Recall Ceiling**: `v2_yolo11n_60ep` achieves `57.35%` `no_helmet` recall and `62.91%` `no_vest` recall; small/occluded targets can still cause false negatives, and `no_goggle` (`26.83%`) remains experimental.
- **No Safety Certification**: Prototype monitoring platform; not certified for safety-critical industrial compliance enforcement.
