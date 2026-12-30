# Phase 7 Report: Final Application Refinement, Model Management & Recruiter Demo Readiness

## 1. Configurable Inference Profiles & Model Management

Implemented `ModelManager` ([services/inference-service/app/model_manager.py](file:///c:/Users/saivi/OneDrive/Documents/VisionGuard%20AI/services/inference-service/app/model_manager.py)) backed by [ml/models/manifest.json](file:///c:/Users/saivi/OneDrive/Documents/VisionGuard%20AI/ml/models/manifest.json), loading **only one model in memory at a time**:

| Profile | Model ID | Architecture | `mAP@50` (val) | `no_helmet` / `no_vest` R | ONNX Size | Single-Img CPU | 4-Stream CPU |
| --- | --- | --- | ---: | ---: | ---: | ---: | ---: |
| `performance` | `v1_yolo11n_25ep` | YOLO11n | `74.40%` | `53.07%` / `61.93%` | `10.10 MB` | `42.60 ms` (`23.48 FPS`) | Baseline |
| **`balanced` (Default)** | **`v2_yolo11n_60ep`** | **YOLO11n** | **`76.53%`** | **`57.35%` / `62.91%`** | **`10.10 MB`** | **`57.24 ms` (`17.47 FPS`)** | **`3.6 FPS/cam` (`84.77 ms`)** |
| `accuracy` | `v3_yolo11s_40ep` | YOLO11s | `79.56%` | `61.45%` / `68.46%` | `36.10 MB` | `135.44 ms` (`7.38 FPS`) | `2.3 FPS/cam` (`216.30 ms`) |

- **Atomic Switching & Guardrails**: Loads and warms up the target model (`640x640`) before atomically swapping engine references, rejects switches (`409 Conflict`) while video jobs are `QUEUED`/`PROCESSING`, resets per-camera ByteTrack state cleanly, and records `model.switched` / `model.rollback` in PostgreSQL `audit_logs`.
- **RBAC**: `POST /api/models/switch` and `POST /api/models/rollback` are restricted to `ADMIN` (`403 Forbidden` for `OPERATOR`).

---

## 2. Sustained 10-Minute Monitoring Verification (`v2_yolo11n_60ep`)

Measured directly with [benchmark_streams.py](file:///c:/Users/saivi/OneDrive/Documents/VisionGuard%20AI/ml/scripts/benchmark_streams.py) (`--model ml/models/v2_yolo11n_60ep/best.onnx --streams 1 --duration-sec 600 --target-fps 4`, saved in [sustained_10m_v2.json](file:///c:/Users/saivi/OneDrive/Documents/VisionGuard%20AI/ml/reports/sustained_10m_v2.json)):

- **Duration**: `600.0 s` (10 min)
- **Frames Processed**: `2,234` (`3.72 FPS` achieved vs `4.0 FPS` target)
- **Dropped Frames**: `0`
- **Mean / Max P95 Latency**: `46.34 ms` / `62.58 ms`
- **CPU / Peak Process RSS**: `506.0%` (multi-core) / `411.5 MB`

---

## 3. Recruiter Demo Mode, Guided Onboarding & UI Refinement

- **Isolated Demo Mode** (`GET /api/demo/status`, `POST /api/demo/reset`): Seeds `[SIMULATED]` cameras (`demo-sim-gate-a`, `demo-sim-bay-b`), restricted zones, safety rules, `[DEMO_SEEDED]` incidents (`OPEN`, `ACKNOWLEDGED`, `RESOLVED`), and an example pending annotation review. Reset is restricted to `ADMIN` and audit-logged.
- **Demo Accounts**: One-click autofill buttons on `/login` (`ADMIN`, `SAFETY_OFFICER`, `OPERATOR`) when `DEMO_MODE=true`.
- **Guided Onboarding**: Added collapsible 8-step walkthrough (`GuidedOnboarding`) on `/dashboard`.
- **Model Insights & Landing Page**: Upgraded [ModelInsightsPage.tsx](file:///c:/Users/saivi/OneDrive/Documents/VisionGuard%20AI/apps/web-dashboard/src/pages/ModelInsightsPage.tsx) with 3-model comparisons, FP32 vs INT8 results, and epoch curves from `results.csv`; refined [LandingPage.tsx](file:///c:/Users/saivi/OneDrive/Documents/VisionGuard%20AI/apps/web-dashboard/src/pages/LandingPage.tsx) around active `v2` metrics and core capabilities.

---

## 4. Security & Reproducibility Verification

- **DNS-Resolved IPv4/IPv6 SSRF Guard** (`validate_source_config`): Resolves RTSP hostnames via `socket.getaddrinfo` and blocks loopback, link-local, unspecified, multicast, and reserved IPv4/IPv6 targets (including `::ffff:127.0.0.1`).
- **Evidence Access Authorization**: `/evidence/{filename}`, `/evidence/clips/{filename}`, and `/evidence/cleanup` enforce HS256 JWT validation when `EVIDENCE_AUTH_REQUIRED=true` (enabled in `docker-compose.yml`).
- **Test Suites**:
  - Python `pytest ml/tests services/inference-service/tests -v`: **26/26 passed** (`4.97s`)
  - NestJS `npm run build && npm test`: **3 suites, 4/4 tests passed**
  - React `npm run build && npm test -- --run`: **4/4 tests passed**
  - Docker E2E (`e2e_pipeline_test.py`, `e2e_phase5b_test.py`, and Phase 7 live model switch/rollback + demo reset): **all passed**
- **Model Integrity**: [acquire_models.py](file:///c:/Users/saivi/OneDrive/Documents/VisionGuard%20AI/ml/scripts/acquire_models.py) verified SHA-256 checksums across all `v1`, `v2`, `v3`, and root `best.pt`/`best.onnx` files.

---

## 5. Captured Phase 7 Screenshots

Stored in `docs/screenshots/phase7/`:
- `01_landing.png` — Landing Page (`v2_yolo11n_60ep` metrics, capabilities, architecture)
- `02_login_demo.png` — Sign-in with Demo Role Autofill
- `03_dashboard_onboarding.png` — Operations Overview + 8-step Guided Walkthrough
- `04_model_insights.png` — Model Insights (`v1` / `v2` / `v3` comparison, FP32 vs INT8, epoch curves)
- `05_settings_models_demo.png` — Settings (Inference Profile Switcher & One-Click Demo Reset)
- `06_incidents_demo.png` — Incident Center with `[DEMO_SEEDED]` / simulated records

## 6. Pending Human Checkpoint
- Independent 25-image Wikimedia Commons external evaluation remains pending user review and approval in `/annotation-studio` followed by `.\.venv\Scripts\python.exe ml/scripts/evaluate_external.py`.
