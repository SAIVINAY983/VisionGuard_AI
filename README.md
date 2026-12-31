# VisionGuard AI
### Real-Time Industrial Safety Intelligence Platform

An end-to-end, AI-assisted industrial safety monitoring prototype combining custom-trained **YOLO11** PPE detection, **CPU-optimized ONNX Runtime** inference, **ByteTrack** anonymous worker tracking, restricted-zone monitoring, human-in-the-loop annotation, and an event-driven **Apache Kafka + NestJS + PostgreSQL** microservices stack.

[![Release](https://img.shields.io/badge/release-v1.1.1-C5F467?style=flat-square&labelColor=080B10)](RELEASE_NOTES.md)
[![License: AGPL v3](https://img.shields.io/badge/License-AGPL--3.0-C5F467?style=flat-square&labelColor=080B10)](LICENSE)
[![Python](https://img.shields.io/badge/Python-3.12%2B-3776AB?style=flat-square&labelColor=080B10)](#technology-stack)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.7-3178C6?style=flat-square&labelColor=080B10)](#technology-stack)
[![React](https://img.shields.io/badge/React-18.3-61DAFB?style=flat-square&labelColor=080B10)](#technology-stack)
[![FastAPI](https://img.shields.io/badge/FastAPI-0.115%2B-009688?style=flat-square&labelColor=080B10)](#technology-stack)
[![NestJS](https://img.shields.io/badge/NestJS-10.4-E0234E?style=flat-square&labelColor=080B10)](#technology-stack)
[![YOLO11](https://img.shields.io/badge/YOLO11-Ultralytics-F59E0B?style=flat-square&labelColor=080B10)](#model-comparison)
[![ONNX Runtime](https://img.shields.io/badge/ONNX_Runtime-1.19%2B-005CED?style=flat-square&labelColor=080B10)](#performance-benchmarks)
[![Apache Kafka](https://img.shields.io/badge/Apache_Kafka-3.9_KRaft-231F20?style=flat-square&labelColor=080B10)](#system-architecture)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16-4169E1?style=flat-square&labelColor=080B10)](#technology-stack)
[![Docker](https://img.shields.io/badge/Docker-Compose-2496ED?style=flat-square&labelColor=080B10)](#installation--quick-start)

![VisionGuard AI — Industrial Intelligence Landing Hero](docs/screenshots/final/landing/02_hero_section.png)

> **Prototype Notice**: VisionGuard AI is an **AI-assisted safety monitoring prototype** built for engineering demonstration and portfolio evaluation. It is **not** a certified safety-critical system and does not replace qualified human supervision. Simulated camera replays and seeded demo records are explicitly labelled throughout the interface.

---

## Live Cloud Demo (₹0/month Free-Tier Deployment)

- **Public Web App (Vercel Hobby):** [https://visionguard-ai-nine.vercel.app/](https://visionguard-ai-nine.vercel.app/)
- **Corresponding Source Code (AGPL-3.0):** [https://github.com/SAIVINAY983/VisionGuard_AI](https://github.com/SAIVINAY983/VisionGuard_AI)
- **Model Registry (Hugging Face Hub, AGPL-3.0):** [saivinay943/visionguard-ai-models](https://huggingface.co/saivinay943/visionguard-ai-models) (`revision: 4899254add52`)

| Layer | Provider (Free Tier) | Endpoint / Details |
| --- | --- | --- |
| **Frontend** | Vercel Hobby (`$0/mo`) | `https://visionguard-ai-nine.vercel.app/` (Vite SPA + `vercel.json` rewrites) |
| **API Gateway** | Render Free (`0.1 CPU, 512 MB`) | `https://visionguard-api-44cu.onrender.com` (`37.7 MiB` measured RSS) |
| **Inference** | Render Free (`0.1 CPU, 512 MB`) | `https://visionguard-inference.onrender.com` (`212.4 MiB` peak RSS, `v2_yolo11n_60ep` ONNX) |
| **Event Bus** | Aiven Apache Kafka `Free-0` | `SASL_SSL` (`SCRAM-SHA-256`, 4 topics × 2 partitions, `250 KiB/s`) |
| **Database** | Neon PostgreSQL 16 (Free) | AWS `us-east-2`, SSL required, `PG_POOL_MAX=5` |

### Cloud-Specific Limitations (Measured)
- **CPU Performance:** Render Free (`0.1 vCPU`) runs `v2_yolo11n_60ep` ONNX at **`947–1194 ms` server-side (`~0.8–1.1 FPS`)** — suitable for image detection and async low-stride video demos, vs `46.34 ms` mean sustained latency on local CPU.
- **Cold Starts:** Render Free services spin down after **15 minutes** of inactivity (~1 min wake-up on the first request).
- **Model Availability:** Only **`v2_yolo11n_60ep` (Balanced)** is baked into the slim `512 MB` cloud image; switching to unavailable `v1`/`v3` returns HTTP `404`. All 3 profiles remain available in the local Docker Compose deployment.
- **Ephemeral Evidence Storage (Deferred):** `/tmp/visionguard-evidence` clears on container restart or redeploy. Persistent cloud object storage (e.g., Supabase Storage free tier) is deferred for this release.
- **Independent External Evaluation (Deferred):** Manual human annotation review of the 25 Wikimedia Commons external test images (`data/external-test/`) is pending; reported metrics are from the original Construction-PPE validation split.

---

## Project Highlights

| Measured & Verified Results | Implemented Capabilities |
| --- | --- |
| **3** GPU-trained YOLO11 model profiles (`v1`, `v2`, `v3`) | **12** Construction-PPE detection classes (`no_helmet` / `no_vest` alerts) |
| **76.53%** `mAP@50` on default `v2_yolo11n_60ep` (`val` split) | **21** frontend routes across **3** role-specific dashboards |
| **46.34 ms** mean latency across a 600s sustained 1-stream test | **5** Docker Compose containers with health checks |
| **39** passing automated tests (`27` Python, `4` NestJS, `8` React) | **36/36** passing live API, RBAC, telemetry & security checks |
| **43** unique verified screenshots (`docs/SCREENSHOTS.md`) | **2** confirmed P1 telemetry regressions fixed in `v1.1.1` |

---

## Problem Statement

Industrial and construction sites face persistent safety gaps that manual supervision alone cannot scale to cover:

- **Missing PPE**: Unnoticed absence of helmets (`no_helmet`) or high-visibility vests (`no_vest`).
- **Manual CCTV Fatigue**: Continuous monitoring across multiple feeds drops human recall quickly.
- **Restricted-Zone Intrusions**: Unauthorized entry near cranes, forklifts, or high-voltage perimeters.
- **Delayed Response & Fragmented Evidence**: Incidents lack correlated timestamps, snapshots, and audit trails.
- **Limited Risk Visibility**: Teams struggle to analyze recurring safety hotspots by shift, zone, or class.

VisionGuard AI addresses these challenges by coupling real-time object detection and tracking with an event-driven incident pipeline, structured evidence storage, and role-specific operational views.

---

## Core Features

- **Computer Vision**: YOLO11 12-class PPE detection, image & async video analysis, binary WebSocket live stream processing, per-camera **ByteTrack** anonymous worker tracking, PPE-to-worker association, normalized polygon restricted-zone detection, **image-space forklift proximity heuristic** (not calibrated meters), temporal violation confirmation (`>= 2` frames), and per-track cooldown suppression (`30s`).
- **Safety Management**: Incident lifecycle (`OPEN → ACKNOWLEDGED → RESOLVED`), rolling evidence snapshots & MP4 clip buffers with retention cleanup, investigation notes & status history, configurable per-camera safety rules, multi-camera registry, shift-wise JSON/CSV/PDF reports, and anonymous worker movement heatmaps.
- **AI Engineering**: Three selectable model profiles (`performance`, `balanced` default, `accuracy`), thread-tuned ONNX Runtime inference, atomic single-model switching (`409` busy-job guard) & rollback, Human-in-the-Loop Annotation Studio with provenance & YOLO export, and live runtime telemetry.
- **Enterprise Application**: `scrypt` + HS256 JWT authentication, backend-enforced RBAC (`ADMIN`, `SAFETY_OFFICER`, `OPERATOR`), three role-specific `/dashboard` views, authenticated Socket.IO real-time updates, **append-only audit log API** (no `UPDATE`/`DELETE` endpoints), responsive desktop/tablet/mobile UI, and isolated Docker Compose deployments.

---

## Role-Specific Dashboards (`/dashboard`)

All three experiences share the single `/dashboard` route and render strictly based on the authenticated role returned by the backend:

- **Administrator** — Infrastructure health (`PG`, `Kafka`, `FastAPI`), user/role counts, active model profile, process/container telemetry, quick actions, and append-only audit trail preview.
- **Safety Officer** — Open/resolved/high-priority incident KPIs, 24h incident trend & category charts (raw counts — no misleading compliance %), pending annotation backlog, active rules, and prioritized investigation queue.
- **Operator** — Multi-camera grid with focus/expand toggle, honest `ACTIVE STREAM` / `SIMULATED · IDLE` / `DISCONNECTED` indicators (no auto-start), live processing FPS/latency/drop counters, and real-time event feed.

| Administrator Command Center | Safety Officer Intelligence Center | Operator Live Operations Center |
| :---: | :---: | :---: |
| ![Admin Dashboard](docs/screenshots/final/dashboards/11_admin_dashboard.png) | ![Safety Officer Dashboard](docs/screenshots/final/dashboards/12_safety_officer_dashboard.png) | ![Operator Dashboard](docs/screenshots/final/dashboards/13_operator_dashboard.png) |

---

## System Architecture

```mermaid
flowchart LR
    Cam["Camera Sources\n(Webcam WS / RTSP / Sim MP4)"] -->|Binary WS / RTSP| Nginx["Nginx Reverse Proxy\n(web-dashboard :5173)"]
    Nginx -->|SPA Static| React["React + TypeScript UI\n(21 Routes)"]
    Nginx -->|/api + Socket.IO /ws| Nest["NestJS API Gateway\n(:3001)"]
    Nginx -->|/inference| FastAPI["FastAPI Inference Service\n(:8001 -> :8000)"]
    FastAPI --> ONNX["ONNX Runtime FP32\n(YOLO11n / YOLO11s)"]
    ONNX --> Track["ByteTrack + Zone Rules\n& Evidence Buffer"]
    Track --> EvStore[("Evidence Volume\n(Snapshots & Clips)")]
    FastAPI -->|Async Events| Kafka["Apache Kafka 3.9 KRaft\n(detections, violations,\nsystem-events, dead-letter)"]
    Kafka -->|Consumer Group| Nest
    Nest -->|Idempotent Upserts| PG[("PostgreSQL 16")]
    Nest -->|Authenticated Socket.IO /ws| React
```

- **Delivery Semantics**: At-least-once Kafka delivery (`acks=all`, retries, DLQ `visionguard.dead-letter`) paired with idempotent PostgreSQL writes (`ON CONFLICT (event_id) DO NOTHING`).

---

## Technology Stack

| Layer | Technologies & Verified Versions |
| --- | --- |
| **Frontend** | React `18.3`, Vite `6.0`, TypeScript `5.7`, Tailwind CSS `3.4`, React Router `7.1`, TanStack Query `5.62`, Recharts `2.15`, Socket.IO Client `4.8`, Lucide React `0.468` |
| **Backend Gateway** | NestJS `10.4`, Node.js `22-alpine`, Express, `kafkajs` `2.2.4`, `pg` `8.13.1`, `socket.io` `4.8.1` |
| **Inference Service** | Python `3.12-slim`, FastAPI `>=0.115.0`, Uvicorn `>=0.32.0`, Pydantic `>=2.9.0`, `confluent-kafka` `>=2.6.0`, `psutil` `>=5.9.0` |
| **ML & Computer Vision** | Ultralytics YOLO11 (`yolo11n`, `yolo11s`), PyTorch, ONNX Runtime `>=1.19.0`, OpenCV (`opencv-python-headless >=4.10.0`), NumPy `>=1.26.0`, ByteTrack |
| **Messaging & Data** | Apache Kafka `3.9.0` (KRaft mode, 4 topics), PostgreSQL `16-alpine` |
| **Auth & Security** | `scrypt` password hashing, HS256 JWT, RBAC guards, login rate limiting (5/60s), DNS-resolved IPv4/IPv6 SSRF guard |
| **Testing & Containers** | `pytest >=8.0.0`, Jest `29.7`, Vitest `2.1.8`, Testing Library, Docker Compose + Nginx `1.27-alpine` |

---

## Dataset & Model Training

- **Source**: Ultralytics **Construction-PPE** dataset (`CC BY 4.0`) — **1,000 images** (**800 train / 200 val**), **12 classes** (`helmet`, `gloves`, `vest`, `boots`, `goggles`, `Person`, `no_helmet`, `no_goggle`, `no_gloves`, `no_boots`, `forklift`, `no_vest`).
- **Preparation**: Verified image integrity, missing labels, invalid boxes, and exact/perceptual duplicates prior to training (see [docs/dataset-report.md](docs/dataset-report.md) and [docs/annotation-and-preprocessing.md](docs/annotation-and-preprocessing.md)).
- **Training**: Executed on free **Google Colab Tesla T4 GPUs** (`15360 MiB`, `640×640`, reproducible seed):
  - Phase 2 baseline: [ml/notebooks/visionguard_ppe_training.ipynb](ml/notebooks/visionguard_ppe_training.ipynb)
  - Phase 6 experiments: [ml/notebooks/visionguard_phase6_experiments.ipynb](ml/notebooks/visionguard_phase6_experiments.ipynb)
- **External Test Split**: **25 independent Wikimedia Commons images** are queued in `/annotation-studio` awaiting manual human review and YOLO export. All metrics below are **validation-split metrics**, not independent external test results.

---

## Model Comparison (`val` Split — 200 Images, 2,961 Instances)

| Metric | V1 Performance (`v1_yolo11n_25ep`) | V2 Balanced (`v2_yolo11n_60ep`, **Default**) | V3 Accuracy (`v3_yolo11s_40ep`) |
| --- | ---: | ---: | ---: |
| **Architecture** | YOLO11n (`2.60M`) | YOLO11n (`2.60M`) | YOLO11s (`9.42M`) |
| **Epochs** | 25 | 60 (fresh fine-tune, `cos_lr`) | 40 (fresh transfer, `cos_lr`) |
| **Precision** | `86.33%` | `86.29%` | **`88.50%`** |
| **Recall** | `67.99%` | `70.51%` | **`73.90%`** |
| **mAP50** | `74.40%` | `76.53%` | **`79.56%`** |
| **mAP50-95** | `52.75%` | `54.59%` | **`58.05%`** |
| **ONNX Size (FP32)** | `10.10 MB` | `10.10 MB` | `36.10 MB` |

**Why V2 Balanced is the default**: `v2_yolo11n_60ep` lifts `no_helmet` recall (`53.07% → 57.35%`) and `no_vest` recall (`61.93% → 62.91%`) over `v1` while sustaining **`3.6 FPS/stream`** across 4 concurrent CPU streams (`84.77 ms` mean latency). Although `v3_yolo11s_40ep` achieves higher validation `mAP@50` (`79.56%`), its CPU latency (`135.44 ms` single-image) degrades 4-stream throughput to `2.3 FPS/stream` (`216.30 ms`). See [docs/phase6-report.md](docs/phase6-report.md) and [docs/screenshots/final/engineering/36_training_curves.png](docs/screenshots/final/engineering/36_training_curves.png).

---

## Performance Benchmarks

Measured on **12th Gen Intel Core i5-1240P CPU** (12 cores / 16 threads, no CUDA GPU, ~16 GB RAM), `640×640`, `conf=0.25`, `iou=0.45`, `5` warm-up iterations:

| Experiment | Model & Config | Latency Mean / P95 | Throughput / Drops | Notes |
| --- | --- | ---: | ---: | --- |
| **ONNX Tuning (idle CPU)** | `v1` baseline → tuned (`6` intra-op, `ORT_SEQUENTIAL`) | `172.28 ms` → **`33.58 ms`** | `5.80` → `29.78 FPS` | `5.13×` speedup (isolated benchmark, not live system FPS) |
| **Quantization (50 val imgs)** | `v1` FP32 vs Dynamic INT8 | **`47.53 ms`** vs `108.08 ms` | `21.04` vs `9.25 FPS` | INT8 was `2.27×` slower on i5-1240P; FP32 retained |
| **Phase 6 Single-Img (Docker active)** | `v1` / **`v2`** / `v3` ONNX FP32 | `42.60` / **`57.24`** / `135.44 ms` | `23.48` / `17.47` / `7.38 FPS` | Isolated 50-image comparison |
| **4-Stream Monitoring (10s/tier)** | **`v2`** vs `v3` (`4.0 FPS` target/stream) | **`84.77 ms`** vs `216.30 ms` | **`3.6`** vs `2.3 FPS/cam` (`0` drops) | Peak RSS: `1105 MB` (`v2`) / `1210 MB` (`v3`) |
| **Sustained 600s Stream Test** | **`v2_yolo11n_60ep`** (`1` stream, `4.0 FPS` target) | **`46.34 ms`** / `62.58 ms` P95 | `3.72 FPS` (`2,234` frames, `0` drops) | Peak process RSS: `411.5 MB` (under tested conditions) |

---

## Installation & Quick Start

### Prerequisites
- Docker Desktop (Linux containers, 8+ GB RAM recommended)
- Python `3.10+` (for running `acquire_models.py` checksum verification)
- Git

### Setup
```bash
git clone https://github.com/SAIVINAY983/VisionGuard_AI.git
cd VisionGuard_AI
cp .env.example .env

# Verify or acquire trained weights (excluded from Git) & validate SHA-256 checksums
python ml/scripts/acquire_models.py
# Or supply an extracted directory / archive generated from the Colab notebooks:
# python ml/scripts/acquire_models.py --source-dir /path/to/models

# Build & start all 5 services
docker compose --env-file .env -f infra/docker/docker-compose.yml up -d --build

# Check container health
docker compose -f infra/docker/docker-compose.yml ps
```

- **Web Dashboard**: `http://localhost:5173` (host port via `WEB_HOST_PORT`)
- **NestJS API Gateway**: `http://localhost:3001/api/health` (`GATEWAY_HOST_PORT`)
- **FastAPI Inference**: `http://localhost:8001/ready` (`INFERENCE_HOST_PORT`)
- **PostgreSQL / Kafka**: `5432` (`POSTGRES_HOST_PORT`) / `9092` (`KAFKA_HOST_PORT`)
- **Stop stack**: `docker compose -f infra/docker/docker-compose.yml down`

For side-by-side port overrides or troubleshooting, see [docs/TROUBLESHOOTING.md](docs/TROUBLESHOOTING.md).

---

## Recruiter Demo

When `DEMO_MODE=true` (default in local setups), `http://localhost:5173/login` provides one-click local demo role autofill for **Administrator**, **Safety Officer**, and **Operator** (credentials are configured via `.env` — see [docs/DEMO_GUIDE.md](docs/DEMO_GUIDE.md)).

**Quick Walkthrough**:
1. Explore the redesigned landing page (`/`), interactive before/after slider, and architecture pipeline.
2. Sign in at `/login` using a demo role card.
3. Inspect the role-specific `/dashboard` experience (`ADMIN` / `SAFETY_OFFICER` / `OPERATOR`).
4. Try `/detect` with `apps/web-dashboard/public/samples/sample_no_helmet.jpg` (real ONNX inference).
5. Review seeded `[DEMO_SEEDED]` incidents at `/incidents` and `[SIMULATED]` camera sources at `/cameras`.
6. Compare `v1` / `v2` / `v3` at `/model-insights` (or switch profiles at `/settings` as `ADMIN`).

---

## Screenshot Showcase

> Full 43-screenshot categorized gallery: **[docs/SCREENSHOTS.md](docs/SCREENSHOTS.md)**

| Split-Screen Login | Interactive Architecture | Model Insights (`v1`/`v2`/`v3`) |
| :---: | :---: | :---: |
| ![Login Page](docs/screenshots/final/auth/08_login_desktop.png) | ![Architecture Pipeline](docs/screenshots/final/landing/05_architecture_pipeline.png) | ![Model Insights](docs/screenshots/final/engineering/34_model_insights.png) |

| Live Monitoring | Incident Investigation | Annotation Studio |
| :---: | :---: | :---: |
| ![Live Monitoring](docs/screenshots/final/computer-vision/21_live_monitoring.png) | ![Incident Details](docs/screenshots/final/safety/29_incident_details.png) | ![Annotation Studio](docs/screenshots/final/computer-vision/26_annotation_studio.png) |

| Detection Studio *(ready state)* | Mobile Landing (`390×844`) | Mobile Operator Dashboard |
| :---: | :---: | :---: |
| ![Detection Studio](docs/screenshots/final/computer-vision/19_image_detection.png) | ![Mobile Landing](docs/screenshots/final/landing/07_landing_mobile.png) | ![Mobile Operator](docs/screenshots/final/dashboards/16_operator_mobile.png) |

*(Note: `19_image_detection.png` shows the clean ready state of `/detect`, not a completed browser upload.)*

---

## Testing & Regression Verification

| Layer | Command / Check | Verified Result |
| --- | --- | --- |
| **Python ML & Inference** | `pytest ml/tests services/inference-service/tests -v` | **27/27 passed** (`4.77s`) |
| **NestJS API Gateway** | `npm run build && npm test` | **3/3 suites, 4/4 tests passed** (`8.88s`) |
| **React Dashboard** | `tsc -b && vite build && vitest run --run` | **2/2 suites, 8/8 tests passed** |
| **Live API & Security Probe** | Login, expired JWT, RBAC, telemetry, switch/rollback, reports, SSRF | **36/36 passed** (`0` failures) |
| **Docker & Clean-Clone** | Isolated `vg_clean` clone, SHA-256 verify, fresh DB, startup & infer | **All 5 containers healthy** |
| **v1.1.1 Fixes** | Nested `telemetry.inference.*` bindings on Admin & Operator dashboards | **2/2 P1 regressions fixed** |

Full matrix: [docs/POST_UI_REGRESSION_REPORT.md](docs/POST_UI_REGRESSION_REPORT.md).

---

## Security & Reliability

- **Auth & RBAC**: `scrypt` password hashing, HS256 JWTs, login rate limiting (5 attempts / 60s), and backend-enforced role guards across NestJS and direct FastAPI `/model/switch`, `/model/rollback`, and `/evidence/cleanup`.
- **WebSockets & Evidence**: `WS_AUTH_REQUIRED=true` (Socket.IO `/ws`) and `EVIDENCE_AUTH_REQUIRED=true` (HS256 JWT on `/evidence/*`), plus path-traversal checks (`.resolve().is_relative_to(...)`).
- **SSRF Protection**: `validate_source_config` resolves RTSP hostnames via `socket.getaddrinfo` and blocks loopback (`127.0.0.0/8`, `::1`, `::ffff:127.0.0.1`), link-local (`169.254.0.0/16`, `fe80::/10`), unspecified, multicast, and reserved ranges.
- **Reliability**: Bounded frame queues, latest-frame backpressure, exponential reconnection backoff, duplicate alert suppression, SHA-256 checksum validation in `acquire_models.py`, and **append-only audit logs through the application API** (no `UPDATE`/`DELETE` endpoints).

---

## Known Limitations

- **Independent External Evaluation**: Pending manual human review and YOLO export of the 25 Wikimedia Commons images in `/annotation-studio`.
- **Browser Upload Verification**: Manual browser upload verification on `/detect` and `/video` remains pending (automated Chrome DevTools MCP `upload_file` was blocked by workspace-root sandboxing).
- **Physical Webcam Testing**: Hardware `getUserMedia` camera testing remains pending (headless environment had no camera attached).
- **Detection Recall**: On `v2_yolo11n_60ep` `val`, `no_helmet` recall is `57.35%` and `no_vest` recall is `62.91%`; small/occluded objects cause false negatives, and `no_goggle` (`26.83%`) remains experimental.
- **Forklift Proximity**: Image-space heuristic only — not calibrated physical distance in meters.
- **Hardware Variance**: CPU throughput depends on host CPU, container limits, and concurrent load.
- **Public Cloud Deployment**: Pending.

---

## Live Deployment Status

- **Local Docker Deployment**: Verified (all 5 containers healthy).
- **Public Cloud Deployment**: Pending (no public URL yet).

---

## Documentation

| Document | Description |
| --- | --- |
| [docs/architecture.md](docs/architecture.md) | Event-driven architecture, model switching & security controls |
| [docs/api.md](docs/api.md) | FastAPI, NestJS REST & Socket.IO API reference |
| [docs/SCREENSHOTS.md](docs/SCREENSHOTS.md) | Complete categorized 43-screenshot gallery |
| [docs/DEMO_GUIDE.md](docs/DEMO_GUIDE.md) | Recruiter demo accounts & 5-minute walkthrough |
| [docs/FINAL_VERIFICATION.md](docs/FINAL_VERIFICATION.md) | Phase 8 QA, security & reproducibility summary |
| [docs/POST_UI_REGRESSION_REPORT.md](docs/POST_UI_REGRESSION_REPORT.md) | `v1.0.0` → `v1.1.1` regression audit & P1 fixes |
| [docs/INTERVIEW_PREPARATION.md](docs/INTERVIEW_PREPARATION.md) | Key CV, distributed systems & security talking points |
| [docs/TROUBLESHOOTING.md](docs/TROUBLESHOOTING.md) | Common Docker, port, auth & RTSP fixes |
| [RELEASE_NOTES.md](RELEASE_NOTES.md) | `v1.0.0` and `v1.1.0` release notes |
| [ml/notebooks/visionguard_phase6_experiments.ipynb](ml/notebooks/visionguard_phase6_experiments.ipynb) | Reproducible Colab T4 GPU training notebook (`v2` & `v3`) |
| [docs/phase6-report.md](docs/phase6-report.md) / [docs/phase7-report.md](docs/phase7-report.md) | GPU experiments, calibration, quantization & 10m V2 report |

---

## Licensing & Attribution

- **Original Project Code**: Licensed under the **GNU Affero General Public License v3.0 (AGPL-3.0)** — see [LICENSE](LICENSE).
- **Third-Party Notices**: See [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) for complete notices and attributions covering:
  - **Ultralytics YOLO11 & Derived Weights** (`AGPL-3.0`; exporting `.pt` to `.onnx` does **not** remove upstream obligations, and public network deployments trigger AGPL-3.0 Section 13 source-availability requirements).
  - **Construction-PPE Dataset** (`CC BY 4.0`, Ultralytics).
  - **25 Independent Wikimedia Commons Test Images** (image-specific `CC0` / `Public Domain` / `CC BY` / `CC BY-SA` licenses, excluded from Git).
  - **ONNX Runtime** (`MIT`) and other runtime dependencies.
- **Trained Weights**: Excluded from Git history (`*.pt`, `*.onnx`); reproduce via the Colab notebooks or verify local copies via `ml/scripts/acquire_models.py`.
