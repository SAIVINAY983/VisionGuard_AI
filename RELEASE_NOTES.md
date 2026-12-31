# VisionGuard AI v1.1.0 Release Notes

**Release Tag**: `v1.1.0` (preserves original `v1.0.0` tag)

## v1.1.0 Highlights
- **Industrial Intelligence Landing Page**: Completely redesigned with obsidian/graphite/signal-lime palette, `Space Grotesk` / `Inter` / `JetBrains Mono`, genuine `v2_yolo11n_60ep` ONNX overlays, interactive before/after comparison slider, accessible 7-node animated architecture pipeline, browser-framed product preview, and interactive 3-model performance lab.
- **Cinematic Split-Screen Login Page**: Real detection overlays, explicit `Simulated Replay` badge, accessible validation, password visibility toggle, and 3 distinct recruiter demo role cards (`Administrator`, `Safety Officer`, `Operator`).
- **Three Role-Specific Dashboards**: Dispatched from `/dashboard` based on backend-verified role (`AdminDashboard`, `SafetyOfficerDashboard`, `OperatorDashboard`) with shared Operations Suite components (`SharedDashboardComponents`).
- **Unified Operations Suite Shell**: Collapsible desktop sidebar with tooltips, responsive mobile/tablet drawer (`lg` breakpoint), breadcrumbs, real-data notifications popover, and strict logout redirect to `/login`.
- **Screenshot Collection**: 43 verified PNG screenshots across desktop (`1920×1080`), tablet (`768×1024`), and mobile (`390×844`) in `docs/screenshots/final/`, indexed in `docs/SCREENSHOTS.md` with a curated 12-image `README.md` showcase.
- **Final Bug Fixes**:
  - Passed `context={{ wsConnected: connected }}` through `Layout.tsx` `<Outlet />` so `SystemHealthPage` and the top-bar badge share the single authoritative Socket.IO connection state.
  - Mapped `AdminDashboard` telemetry cards to actual `telemetry.py` keys (`process_cpu_percent`, `process_memory_mb`, `uptime_seconds`, `total_active_tracks`) with clear process vs. container tooltips.
  - Redirected to `/login` on sign-out and removed the unauthenticated sidebar bypass.
  - Updated audit-log copy to accurately describe `append-only (no UPDATE/DELETE API endpoints)`.

---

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
