# VisionGuard AI — Recruiter & Evaluator Demo Guide

## 1. Starting the Stack

```bash
cp .env.example .env
py ml/scripts/acquire_models.py
docker compose -f infra/docker/docker-compose.yml up -d --build
```

Open **http://localhost:5173** once all 5 services (`postgres`, `kafka`, `inference-service`, `api-gateway`, `web-dashboard`) report healthy.

---

## 2. Demo Accounts (`DEMO_MODE=true`)

On **http://localhost:5173/login**, click any of the three role quick-fill buttons:

| Role | Email | Password | Capabilities |
| --- | --- | --- | --- |
| **ADMIN** | `admin@visionguard.local` | `Admin@VisionGuard1` | Full access: model profile switching (`v1`/`v2`/`v3`), rollback, user management, demo reset |
| **SAFETY_OFFICER** | `officer@visionguard.local` | `Officer@VisionGuard1` | Incident acknowledgment/resolution, HITL Annotation Studio approval & YOLO export, shift PDF/CSV reports, audit logs |
| **OPERATOR** | `operator@visionguard.local` | `Operator@VisionGuard1` | Live monitoring, Detection Studio, Video Analysis, incident acknowledgment |

> **Important**: Seeded `[DEMO_SEEDED]` incidents and `[SIMULATED]` camera feeds are isolated demonstration records and never represent live industrial activity.

---

## 3. Recommended 5-Minute Walkthrough

1. **Landing & Architecture (`/`)**: Review active `v2_yolo11n_60ep` metrics, 3-model profiles, and real validation samples.
2. **Sign In (`/login`) & Dashboard (`/dashboard`)**: Sign in as `ADMIN` and use the 8-step **Guided Platform Walkthrough**.
3. **Detection Studio (`/detect`)**: Upload `apps/web-dashboard/public/samples/sample_no_helmet.jpg` to run real ONNX inference (`~57 ms` CPU) and inspect bounding boxes + latency breakdown.
4. **Video Analysis (`/video`)**: Upload `apps/web-dashboard/public/samples/sample_site_walkthrough.mp4` to observe async queue processing (`202 Accepted` → `COMPLETED`) and temporal violation confirmation.
5. **Zones & Incidents (`/zones`, `/incidents`)**: Inspect normalized polygon exclusion zones (`Crane Swing Exclusion Zone`) and transition a seeded incident `OPEN → ACKNOWLEDGED → RESOLVED`.
6. **Model Insights (`/model-insights`) & Settings (`/settings`)**: Compare `v1` vs `v2` vs `v3`, test `ADMIN` profile switching (`balanced` ↔ `performance` + rollback), or trigger **One-Click Reset Demo Environment**.
