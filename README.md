# VisionGuard AI

**Real-Time Industrial Safety Monitoring and Violation Detection System**

VisionGuard AI is an end-to-end computer vision and event-driven distributed system designed to detect Personal Protective Equipment (PPE) compliance and safety violations in industrial and construction environments in real time.

## Architecture & Technology Stack

- **Computer Vision & ML**: Python, Ultralytics YOLO, PyTorch, OpenCV
- **Inference Service**: ONNX Runtime, FastAPI
- **Backend & Event Streaming**: Node.js, NestJS, Apache Kafka, PostgreSQL
- **Frontend Dashboard**: React, TypeScript, Tailwind CSS
- **Infrastructure**: Docker, Linux

## Monorepo Structure

```text
visionguard-ai/
├── apps/
│   └── web-dashboard/          # React + TypeScript + Tailwind CSS (Phase 4+)
├── data/
│   └── construction-ppe/       # Dataset archive & extracted splits (gitignored)
├── docs/
│   ├── annotation-and-preprocessing.md  # Class imbalance, CVAT/LabelImg, augmentation
│   ├── dataset-report.md                # Generated dataset statistics & validation report
│   ├── dataset.md                       # Dataset source, license, and preparation guide
│   └── samples/                         # Annotated sample images covering all 12 classes
├── infra/
│   └── docker/                 # Docker Compose & container configs (Phase 3+)
├── ml/
│   ├── inference/              # OOP ONNX Runtime + OpenCV inference engine
│   ├── models/                 # Trained .pt and .onnx weights (gitignored)
│   ├── notebooks/              # Reproducible Google Colab GPU training notebook
│   ├── reports/                # Machine-readable validation, stats & benchmark reports
│   ├── scripts/                # Dataset, sample inspection & benchmarking scripts
│   ├── tests/                  # Unit tests for preprocessing, NMS & bbox transforms
│   └── requirements.txt        # Python dependencies for ML & dataset tooling
├── services/
│   ├── api-gateway/            # NestJS + Kafka + PostgreSQL service (Phase 3+)
│   └── inference-service/      # FastAPI + ONNX Runtime service (Phase 3+)
├── .env.example                # Environment configuration template
├── .gitignore                  # Git ignore rules
└── README.md                   # Project documentation
```

## Project Phases

1. **Phase 1: Project Foundation and Dataset Preparation** *(Completed)*
   - Local environment & hardware inspection
   - Monorepo initialization & documentation
   - Ultralytics Construction-PPE dataset verification, download, validation, and reporting
2. **Phase 2: Computer Vision Model Training, Evaluation and Inference Optimization** *(Completed)*
   - Sample inspection, class imbalance analysis, and CVAT/LabelImg external test workflow
   - Reproducible Google Colab GPU training (`yolo11n.pt`, 25 epochs on Tesla T4: `mAP50=0.7440`, `mAP50-95=0.5275`, `Precision=0.8633`, `Recall=0.6799`)
   - OOP ONNX Runtime + OpenCV inference engine (`ml/inference/onnx_engine.py`)
   - PyTorch CPU (`10.16 FPS` model-only) vs ONNX Runtime CPU (`6.17 FPS` model-only) benchmark (`mean IoU=0.9461`)
   - Unit & real-model integration tests (`8/8` passing) — see [docs/phase2-report.md](docs/phase2-report.md)
3. **Phase 3: Inference Optimization, FastAPI, NestJS, Kafka & PostgreSQL** *(Completed & Live Docker E2E Verified)*
   - ONNX Runtime CPU optimization (`172.28 ms` → `33.58 ms` e2e, `29.78 FPS` on i5-1240P)
   - Unified OOP inference interface (`ml/inference/base.py`, `onnx_engine.py`, `pytorch_engine.py`, `factory.py`)
   - FastAPI inference microservice (`services/inference-service/`) with bounded video queue & `ViolationDetector`
   - NestJS API Gateway (`services/api-gateway/`) with PostgreSQL migrations, KafkaJS consumer + DLQ, and Socket.IO WebSockets
   - Docker Compose stack (`infra/docker/docker-compose.yml`) — see [docs/architecture.md](docs/architecture.md) and [docs/api.md](docs/api.md)
4. **Phase 4: Real-Time Frontend Dashboard & Integration** *(Completed & Browser Verified)*
   - React 18 + TypeScript + Tailwind CSS industrial command center (`apps/web-dashboard/`)
   - Nginx reverse proxy (`/api/`, `/inference/`, `/socket.io/`), Vitest (`4/4` passed), `tsc -b && vite build` passed — see [docs/phase4-report.md](docs/phase4-report.md)
5. **Phase 5A: Real-Time Computer Vision & Industrial Command Center** *(Completed & Live Verified)*
   - Live browser webcam binary WebSocket inference, per-camera ByteTrack (`97.56%` crowded-scene PPE association), multi-camera registry, restricted zones, safety rules, incident center, and telemetry — see [docs/phase5a-report.md](docs/phase5a-report.md)
6. **Phase 5B: Enterprise Safety Features & Human-in-the-Loop CV** *(Completed & Live Verified)*
   - RBAC Authentication (`ADMIN`, `SAFETY_OFFICER`, `OPERATOR`), scrypt + HS256 JWT, login rate limiting, audit logs, authenticated WebSockets
   - Bounded rolling evidence clip replay & retention cleanup, HITL Annotation Studio & YOLO export, forklift image-space proximity heuristic, worker movement heatmaps, camera health monitoring, and shift CSV/PDF reporting — see [docs/phase5b-report.md](docs/phase5b-report.md)
7. **Phase 6: Model Improvement, Independent Evaluation & Production Reliability** *(GPU Experiments, Selection, Calibration, Security Audit & Clean-Clone Verified)*
   - Executed Colab T4 GPU experiments: `v2_yolo11n_60ep` (`mAP50=0.7653`, `no_helmet R=0.5735`, `no_vest R=0.6291`, `57.24 ms` CPU / `3.6 FPS` across 4 streams) and `v3_yolo11s_40ep` (`mAP50=0.7956`, `135.44 ms` CPU / `2.3 FPS` across 4 streams)
   - Promoted **`v2_yolo11n_60ep`** as active model (`ml/models/manifest.json`), preserving `v1_yolo11n_25ep` as fallback; `val` threshold `0.25` frozen, FP32 ONNX retained over INT8 (`47.53 ms` vs `108.08 ms`), security audit fixes, clean-clone verified, and 25 external images queued in `/annotation-studio` — see [docs/phase6-report.md](docs/phase6-report.md)
8. **Phase 7: Model Management, Recruiter Demo & Production Verification** *(Completed & Verified)*
   - Configurable single-model profiles (`performance`=`v1`, `balanced`=`v2` default, `accuracy`=`v3`) with atomic warm-up switching, active-job guard (`409`), rollback, and RBAC audit logging
   - Sustained 10-minute `v2_yolo11n_60ep` monitoring test (`2,234` frames, `3.72 FPS`, `0` dropped frames, `46.34 ms` mean latency, `411.5 MB` peak RSS)
   - Isolated recruiter demo mode (`POST /api/demo/reset`), 8-step guided walkthrough, upgraded `ModelInsightsPage` & `LandingPage`, DNS-resolved IPv4/IPv6 SSRF guard, JWT-protected evidence access, and SHA-256 verified `acquire_models.py` — see [docs/phase7-report.md](docs/phase7-report.md)
9. **Phase 8: Final QA, Security Verification, Clean-Clone & v1.0.0 Release** *(Completed & Verified)*
   - Verified all 21 frontend routes (`0` console errors), authenticated WebSocket (`WS_AUTH_REQUIRED=true`), direct FastAPI `ADMIN` model-switch authorization (`401`/`403`/`200`), tablet/mobile responsive layouts, and full isolated clean-clone Docker Compose build & startup
   - See [docs/FINAL_VERIFICATION.md](docs/FINAL_VERIFICATION.md), [docs/DEMO_GUIDE.md](docs/DEMO_GUIDE.md), [docs/INTERVIEW_PREPARATION.md](docs/INTERVIEW_PREPARATION.md), [docs/TROUBLESHOOTING.md](docs/TROUBLESHOOTING.md), and [RELEASE_NOTES.md](RELEASE_NOTES.md)

## Application Screenshots

> Full categorized 43-screenshot gallery: **[docs/SCREENSHOTS.md](docs/SCREENSHOTS.md)**

| Cinematic Landing Hero | Split-Screen Login | Interactive Architecture |
| :---: | :---: | :---: |
| ![Landing Hero](docs/screenshots/final/landing/02_hero_section.png) | ![Login](docs/screenshots/final/auth/08_login_desktop.png) | ![Architecture](docs/screenshots/final/landing/05_architecture_pipeline.png) |

| Admin Command Center | Safety Officer Intelligence | Operator Live Center |
| :---: | :---: | :---: |
| ![Admin Dashboard](docs/screenshots/final/dashboards/11_admin_dashboard.png) | ![Safety Officer Dashboard](docs/screenshots/final/dashboards/12_safety_officer_dashboard.png) | ![Operator Dashboard](docs/screenshots/final/dashboards/13_operator_dashboard.png) |

| Detection Studio | Live Monitoring | Incident Investigation |
| :---: | :---: | :---: |
| ![Detection Studio](docs/screenshots/final/computer-vision/19_image_detection.png) | ![Live Monitoring](docs/screenshots/final/computer-vision/21_live_monitoring.png) | ![Incident Details](docs/screenshots/final/safety/29_incident_details.png) |

| Annotation Studio | Model Insights (v1/v2/v3) | Mobile Experience |
| :---: | :---: | :---: |
| ![Annotation Studio](docs/screenshots/final/computer-vision/26_annotation_studio.png) | ![Model Insights](docs/screenshots/final/engineering/34_model_insights.png) | ![Mobile Landing](docs/screenshots/final/landing/07_landing_mobile.png) |

## Quick Start (Docker Compose & Demo Mode)

```bash
cp .env.example .env
py ml/scripts/acquire_models.py   # or --source-dir / --source-zip after Colab training
docker compose -f infra/docker/docker-compose.yml up -d --build
```

Open `http://localhost:5173/login` and use the one-click **Demo Account** autofill (`ADMIN`, `SAFETY_OFFICER`, `OPERATOR`), or visit `http://localhost:5173/settings` as `ADMIN` to switch inference profiles (`performance` / `balanced` / `accuracy`) or reset the isolated demo environment.

## Licensing & Attribution
- **Dataset**: Ultralytics Construction-PPE (`CC BY 4.0`) + 25 Wikimedia Commons external test images (`CC0` / `Public Domain` / `CC BY` / `CC BY-SA`, attributed in `data/external-test/manifest.json`).
- **Model Weights & Framework**: Ultralytics YOLO11 (`AGPL-3.0`). Trained weights are excluded from Git; run `py ml/scripts/acquire_models.py` or the Colab notebooks to obtain them.

## Setup & Commands

### Install ML Dependencies
```bash
py -m pip install -r ml/requirements.txt
```

### Phase 1: Dataset Preparation & Validation
```bash
py ml/scripts/download_dataset.py
py ml/scripts/validate_dataset.py
py ml/scripts/generate_dataset_report.py
```

### Phase 2: Sample Inspection, Testing & Benchmarking
```bash
# Generate annotated sample images covering all 12 classes
py ml/scripts/inspect_samples.py

# Run unit tests for preprocessing, NMS, and coordinate restoration
py -m pytest ml/tests -v

# After downloading best.pt and best.onnx from Colab into ml/models/:
py ml/scripts/benchmark_inference.py --pt ml/models/best.pt --onnx ml/models/best.onnx
```

See [docs/dataset.md](docs/dataset.md) and [docs/annotation-and-preprocessing.md](docs/annotation-and-preprocessing.md) for full details.
