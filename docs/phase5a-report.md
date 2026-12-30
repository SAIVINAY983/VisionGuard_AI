# Phase 5A Report: Real-Time Computer Vision & Industrial Command Center

## 1. Architecture & Milestones Implemented

- **Milestone A — Live Browser Webcam & `CameraStreamManager`** ([stream_manager.py](file:///c:/Users/saivi/OneDrive/Documents/VisionGuard%20AI/services/inference-service/app/stream_manager.py), [LiveMonitoringPage.tsx](file:///c:/Users/saivi/OneDrive/Documents/VisionGuard%20AI/apps/web-dashboard/src/pages/LiveMonitoringPage.tsx)):
  - Binary WebSocket ingestion (`WS /ws/stream/{camera_id}`), bounded latest-frame `deque(maxlen=1)` backpressure, dropped-frame counters, RTSP/USB/simulated video puller with exponential backoff (`1s → 30s`), SSRF host blocking, and credential redaction.
- **Milestone B — Per-Camera ByteTrack & PPE Association** ([tracker.py](file:///c:/Users/saivi/OneDrive/Documents/VisionGuard%20AI/services/inference-service/app/tracker.py)):
  - Two-stage ByteTrack association (`track_high_thresh=0.40`, `track_low_thresh=0.15`, `track_buffer=15`) with temporary per-camera `track_id`s (zero facial recognition/biometrics), containment + vertical-region PPE-to-worker association, and track-aware violation cooldown.
- **Milestone C — Multi-Camera Management** ([camera.service.ts](file:///c:/Users/saivi/OneDrive/Documents/VisionGuard%20AI/services/api-gateway/src/camera/camera.service.ts), [CamerasPage.tsx](file:///c:/Users/saivi/OneDrive/Documents/VisionGuard%20AI/apps/web-dashboard/src/pages/CamerasPage.tsx)):
  - PostgreSQL `cameras` table ([002_phase5a.sql](file:///c:/Users/saivi/OneDrive/Documents/VisionGuard%20AI/services/api-gateway/migrations/002_phase5a.sql)), CRUD + `start`/`stop`/`restart` REST APIs, and 1/2/4-grid layout.
- **Milestone D — Restricted Zone Detection** ([zone_detector.py](file:///c:/Users/saivi/OneDrive/Documents/VisionGuard%20AI/services/inference-service/app/zone_detector.py), [ZonesPage.tsx](file:///c:/Users/saivi/OneDrive/Documents/VisionGuard%20AI/apps/web-dashboard/src/pages/ZonesPage.tsx)):
  - Interactive SVG polygon editor storing normalized coordinates in `restricted_zones`, ray-casting point-in-polygon using worker foot-anchor `((x1+x2)/2W, y2/H)`, temporal confirmation (`2` frames), cooldown (`30s`), and `zone.entered` / `zone.occupied` / `zone.exited` events.
- **Milestone E — Configurable Safety Rule Engine** ([rule_engine.py](file:///c:/Users/saivi/OneDrive/Documents/VisionGuard%20AI/services/inference-service/app/rule_engine.py), [RulesPage.tsx](file:///c:/Users/saivi/OneDrive/Documents/VisionGuard%20AI/apps/web-dashboard/src/pages/RulesPage.tsx)):
  - Per-camera `safety_rules` (`helmet_required`, `vest_required`, `restricted_zone_enabled`, experimental `max_occupancy`, `confidence_threshold`, `cooldown_seconds`, `severity`).
- **Milestones F & G — Real-Time Incident Center & Live Telemetry** ([IncidentsPage.tsx](file:///c:/Users/saivi/OneDrive/Documents/VisionGuard%20AI/apps/web-dashboard/src/pages/IncidentsPage.tsx), [TelemetryPage.tsx](file:///c:/Users/saivi/OneDrive/Documents/VisionGuard%20AI/apps/web-dashboard/src/pages/TelemetryPage.tsx), [telemetry.py](file:///c:/Users/saivi/OneDrive/Documents/VisionGuard%20AI/services/inference-service/app/telemetry.py)):
  - Live incident feed with severity, track ID, zone ID, evidence snapshots, muted/unmuted audio alert toggle, timeline, and live `psutil` + stream + Kafka telemetry (`/api/telemetry`).

---

## 2. Multi-Stream CPU Benchmark (12th Gen Intel Core i5-1240P)

Measured with [benchmark_streams.py](file:///c:/Users/saivi/OneDrive/Documents/VisionGuard%20AI/ml/scripts/benchmark_streams.py) (`4.0 FPS` target per stream, `10.0s` per tier, ONNX Runtime `intra=6`, full results in [stream_benchmark_report.json](file:///c:/Users/saivi/OneDrive/Documents/VisionGuard%20AI/ml/reports/stream_benchmark_report.json)):

| Active Streams | Target FPS/Stream | Achieved FPS/Stream | Dropped Frames | Mean Latency | Max P95 Latency | Peak Process RAM |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| **1** | 4.0 | **3.90** | 0 | 40.80 ms | 47.48 ms | 191.43 MB |
| **2** | 4.0 | **3.90** | 0 | 75.31 ms | 142.32 ms | 238.20 MB |
| **4** | 4.0 | **3.90** | 0 | 63.22 ms | 98.26 ms | 256.20 MB |

- **Recommended Safe Default**: `4.0 FPS` per camera protects CPU & RAM (`<= 256 MB` inference process RSS) with `0` dropped frames up to 4 concurrent streams.

---

## 3. Verification & Limitations

- **Python Unit & Integration Tests** (`pytest services/inference-service/tests -v`): **11/11 passed** (`2.33s`).
- **NestJS Build & Tests** (`npm run build && npm test`): **2/2 suites passed**.
- **React Tests & Build** (`npm test && npm run build`): **4/4 Vitest tests passed**; `tsc -b && vite build` passed.
- **Live Docker E2E (`e2e_phase5a_test.py`)**: **PASSED** (`e2e-ws-cam` registered, zone + rule synced, 2 WS frames processed with `active_tracks=6`, `6` zone events, `9` violations persisted via Kafka → PostgreSQL, `/api/telemetry` verified).
- **Live Browser Verification**: All 6 new routes (`/live-monitoring`, `/cameras`, `/zones`, `/rules`, `/incidents`, `/telemetry`) verified in Chrome with **0** console errors and **0** failed network requests.
- **Disclosed Limitations**:
  - A 10-minute continuous sustained soak test was not run in this session (10s per-tier stream benchmarks were executed).
  - Physical laptop `getUserMedia` webcam capture requires interactive user browser permission and was not triggered in automated Chrome; the binary WebSocket `/inference/ws/stream/{camera_id}` pipeline was verified end-to-end with real JPEG frames.
  - Pre-event/post-event MP4 clip recording was deferred in favor of timestamped evidence snapshots to stay within the 16 GB host memory budget.
