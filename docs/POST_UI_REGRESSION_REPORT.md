# Post-UI Redesign Functional Regression Report (v1.1.0 → v1.1.1)

**Date**: December 31, 2026  
**Baseline Compared**: `v1.0.0` vs. `v1.1.0` (`872cf31`)  
**Target Release**: `v1.1.1` (preserves `v1.0.0` and `v1.1.0`)  
**Live Stack**: `http://localhost:5173/` (`web-dashboard`, `api-gateway`, `inference-service`, `kafka`, `postgres` — all healthy)

---

## 1. Executive Summary

- **Live API / RBAC / Security / Telemetry Probe**: **36/36 passed** (`TOTAL FAILURES: 0`)
- **Automated Test Suites**:
  - Python `pytest ml/tests services/inference-service/tests -v`: **27/27 passed** (`4.77s`)
  - NestJS `npm run build && npm test`: **3/3 suites, 4/4 tests passed** (`8.88s`)
  - React `tsc -b && vite build && vitest run --run`: **2/2 suites, 8/8 tests passed**
- **Regressions Discovered**: **2 confirmed P1 frontend bugs** introduced in the `v1.1.0` dashboard redesign:
  1. `AdminDashboard.tsx` read top-level `telemetryQ.data.{process_cpu_percent, process_memory_mb, uptime_seconds, total_active_tracks}` instead of nested `telemetryQ.data.inference.*`, causing `Unavailable` values even when FastAPI returned live metrics.
  2. `OperatorDashboard.tsx` read top-level `telemetryQ.data.streams` instead of nested `telemetryQ.data.inference.streams`, leaving active stream counters at `0`.
- **Regressions Fixed & Retested**: **2/2 fixed** (`AdminDashboard.tsx` and `OperatorDashboard.tsx`).
- **Previously Fixed in `v1.1.0` & Verified**: `Layout.tsx` `<Outlet context={{ wsConnected: connected }} />`, logout redirect to `/login`, removal of `!user ||` sidebar filter bypass, and accurate `append-only (no UPDATE/DELETE API endpoints)` wording.
- **Unresolved Blockers (Honest Disclosure)**: Browser-driven file upload on `/detect` and `/video` remains **BLOCKED** by Chrome DevTools MCP workspace-root restrictions; physical hardware webcam (`getUserMedia`) remains **NOT TESTED** in headless Chrome.

---

## 2. Feature-by-Feature Regression Matrix

| Feature | Route | Authorized Role | Test Action | Expected Result | Actual Result | Verification Method | Status | Severity | Fix Applied | Retest Result |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Landing Page | `/` | Public | Render, scroll reveal, slider, architecture, model lab | All sections & WebP assets load | 22/22 HTTP 200, 0 console errors | Chrome DevTools | PASS | — | — | — |
| Login & Demo Auth | `/login` | Public | Invalid login, valid logins (3 roles), expired JWT | `401` invalid/expired, `201` valid, role redirect | Exact match | Live probe + Chrome | PASS | — | — | — |
| Logout Redirect | All | All roles | Click Sign out | Clears JWT, navigates to `/login`, restricts nav | Navigates to `/login` | Code audit + build | PASS | — | Fixed in `v1.1.0` | Verified |
| Admin Dashboard | `/dashboard` | `ADMIN` | Load infra, users, model profile, telemetry, audit | Live `inference.*` telemetry renders | Initially `Unavailable` (nested key mismatch) | Live probe + code audit | **PASS (fixed)** | **P1** | Bound `telemetryQ.data?.inference.*` | Rebuilt & verified |
| Safety Officer Dashboard | `/dashboard` | `SAFETY_OFFICER` | Load KPIs, trends, category chart, queue, rules | Data loads with no compliance % | Exact match | Live probe + Chrome | PASS | — | — | — |
| Operator Dashboard | `/dashboard` | `OPERATOR` | Load camera grid, live stream stats, event feed | Reads `inference.streams` | Initially read top-level `.streams` | Code audit + live probe | **PASS (fixed)** | **P1** | Bound `telemetryQ.data?.inference?.streams` | Rebuilt & verified |
| System Health WS | `/health` | `ADMIN` | Compare `/health` WS badge to top-bar badge | Both use single `connected` state | Shared `<Outlet context={{ wsConnected }}>` | Code audit + Chrome | PASS | — | Fixed in `v1.1.0` | Verified |
| Model Switch / Rollback | `/settings`, API | `ADMIN` only | `401` unauth, `403` OP/OFF, switch `v1`, rollback `v2` | Atomic swap, restored to `v2_yolo11n_60ep` | Exact match | Live probe (`36/36`) | PASS | — | — | — |
| Evidence Cleanup Auth | API | `ADMIN`/`OFFICER` | `401` unauth, `403` OP, `200` OFF | Strict RBAC enforced | Exact match | Live probe (`36/36`) | PASS | — | — | — |
| Reports JSON/CSV/PDF | `/reports`, API | `ADMIN`/`OFFICER` | `GET /reports/summary`, `/export/csv`, `/export/pdf` | `200`, valid CSV & `%PDF-1.4` | Exact match | Live probe (`36/36`) | PASS | — | — | — |
| RTSP SSRF Guard | API | `ADMIN` | Register `rtsp://[::ffff:127.0.0.1]:554/live` | Blocked `400` | `400` returned | Live probe + pytest | PASS | — | — | — |
| Annotation Queue | `/annotation-studio` | `ADMIN`/`OFFICER` | Read `GET /annotations?status=PENDING` | Returns array; external images untouched | `200`, `list` (untouched) | Live probe + Chrome | PASS | — | — | — |
| Violations & Incidents | `/violations`, `/incidents` | All roles | `GET /violations?limit=5` | Returns `{ data: [], pagination: {} }` | Exact match | Live probe + Chrome | PASS | — | — | — |
| Cameras & Rules | `/cameras`, `/rules` | Role-scoped | `GET /cameras`, `GET /rules` | Returns arrays | Exact match | Live probe + Chrome | PASS | — | — | — |
| Image Upload (Browser) | `/detect` | All roles | Upload local JPG via browser picker | Bounding boxes & latency render | MCP `upload_file` denied workspace path | Chrome DevTools MCP | **BLOCKED** | P2 (tool) | Manual test required | Pending user |
| Video Upload (Browser) | `/video` | All roles | Upload local MP4 via browser picker | Async progress & detections | MCP `upload_file` denied workspace path | Chrome DevTools MCP | **BLOCKED** | P2 (tool) | Manual test required | Pending user |
| Physical Webcam | `/live-monitoring` | All roles | `getUserMedia` hardware camera | Live frames over binary WS | Headless environment has no webcam | N/A | **NOT TESTED** | P3 (env) | Manual test required | Pending user |

---

## 3. Manual Verification Instructions for Blocked Browser Items
1. Open `http://localhost:5173/detect`, select `apps/web-dashboard/public/samples/sample_no_helmet.jpg`, click **Run Inference**, and confirm bounding boxes + latency appear.
2. Open `http://localhost:5173/video`, select `apps/web-dashboard/public/samples/sample_site_walkthrough.mp4`, submit job, and confirm status transitions to `COMPLETED` with violation counts.
3. Open `http://localhost:5173/live-monitoring` on a device with a webcam, grant browser permission, and confirm live detection overlays stop cleanly on navigation away.

---

## 4. Changed Files
- [AdminDashboard.tsx](file:///c:/Users/saivi/OneDrive/Documents/VisionGuard%20AI/apps/web-dashboard/src/components/dashboard/AdminDashboard.tsx)
- [OperatorDashboard.tsx](file:///c:/Users/saivi/OneDrive/Documents/VisionGuard%20AI/apps/web-dashboard/src/components/dashboard/OperatorDashboard.tsx)
- [docs/POST_UI_REGRESSION_REPORT.md](file:///c:/Users/saivi/OneDrive/Documents/VisionGuard%20AI/docs/POST_UI_REGRESSION_REPORT.md)
