# VisionGuard AI — Final Screenshot Gallery

Captured directly from the live running Docker application (`http://localhost:5173/`) on **December 31, 2026** across desktop (`1920×1080`), tablet (`768×1024`), and mobile (`390×844`) viewports.

- **Total Unique Screenshots Captured**: `43` high-resolution PNGs
- **Console Errors**: `0` across all 4 capture batches
- **Failed Network Requests**: `0` (all API, font, image, and authenticated `/inference/evidence/*.jpg` requests returned HTTP `200`/`304`)
- **Privacy & Integrity**: No passwords, JWTs, or private keys exposed. Demo/simulated states are explicitly labelled. The pending 25 external Wikimedia Commons annotations in `/annotation-studio` were left completely untouched.

---

## 1. Landing Page (`docs/screenshots/final/landing/`)
| File | Caption |
| --- | --- |
| [01_landing_full.png](screenshots/final/landing/01_landing_full.png) | Full-page editorial Industrial Intelligence landing page (`1920×1080`). |
| [02_hero_section.png](screenshots/final/landing/02_hero_section.png) | Cinematic hero with genuine `v2_yolo11n_60ep` ONNX bounding-box overlays and `SIMULATED REPLAY` label. |
| [03_detection_showcase.png](screenshots/final/landing/03_detection_showcase.png) | Interactive before/after raw-vs-prediction image comparison slider. |
| [04_product_preview.png](screenshots/final/landing/04_product_preview.png) | Browser-framed interactive workspace preview with route tabs. |
| [05_architecture_pipeline.png](screenshots/final/landing/05_architecture_pipeline.png) | Interactive 7-node SVG/HTML architecture pipeline with `Apache Kafka` inspector selected. |
| [06_model_performance_lab.png](screenshots/final/landing/06_model_performance_lab.png) | Interactive 3-model comparison lab (`Performance`, `Balanced`, `Accuracy`). |
| [07_landing_mobile.png](screenshots/final/landing/07_landing_mobile.png) | Mobile landing page (`390×844`). |

---

## 2. Authentication (`docs/screenshots/final/auth/`)
| File | Caption |
| --- | --- |
| [08_login_desktop.png](screenshots/final/auth/08_login_desktop.png) | Split-screen cinematic login page (`1920×1080`). |
| [09_login_mobile.png](screenshots/final/auth/09_login_mobile.png) | Single-column mobile login page (`390×844`). |
| [10_demo_role_selection.png](screenshots/final/auth/10_demo_role_selection.png) | Recruiter demo role selector with Administrator card active (password masked). |

---

## 3. Role-Specific Dashboards (`docs/screenshots/final/dashboards/`)
| File | Caption |
| --- | --- |
| [11_admin_dashboard.png](screenshots/final/dashboards/11_admin_dashboard.png) | Administrator Command Center (`PG`/`KAFKA`/`INFERENCE` health, users, model profile, audit trail). |
| [12_safety_officer_dashboard.png](screenshots/final/dashboards/12_safety_officer_dashboard.png) | Safety Intelligence Center (full-page: incident KPIs, charts, active rules, investigation queue). |
| [13_operator_dashboard.png](screenshots/final/dashboards/13_operator_dashboard.png) | Live Operations Center (multi-camera grid with honest `SIMULATED · IDLE` / `DISCONNECTED` badges & event feed). |
| [14_admin_mobile.png](screenshots/final/dashboards/14_admin_mobile.png) | Administrator dashboard on mobile (`390×844`). |
| [15_safety_officer_mobile.png](screenshots/final/dashboards/15_safety_officer_mobile.png) | Safety Officer dashboard on mobile (`390×844`). |
| [16_operator_mobile.png](screenshots/final/dashboards/16_operator_mobile.png) | Operator dashboard on mobile (`390×844`). |
| [17_collapsed_sidebar.png](screenshots/final/dashboards/17_collapsed_sidebar.png) | Collapsible desktop icon-rail sidebar with tooltips. |
| [18_notifications_panel.png](screenshots/final/dashboards/18_notifications_panel.png) | Real-data notifications popover showing recent `OPEN` violations. |

---

## 4. Computer Vision Workflows (`docs/screenshots/final/computer-vision/`)
| File | Caption |
| --- | --- |
| [19_image_detection.png](screenshots/final/computer-vision/19_image_detection.png) | Detection Studio (`/detect` clean state; local browser upload blocked by MCP workspace-root restriction). |
| [20_video_analysis.png](screenshots/final/computer-vision/20_video_analysis.png) | Async Video Analysis workspace (`/video`). |
| [21_live_monitoring.png](screenshots/final/computer-vision/21_live_monitoring.png) | Live Browser Webcam binary WebSocket monitoring workspace (`/live-monitoring`). |
| [23_camera_management.png](screenshots/final/computer-vision/23_camera_management.png) | Multi-Camera Management (`/cameras`) with 1/2/4-Grid controls and 3 registered cameras. |
| [24_restricted_zone_editor.png](screenshots/final/computer-vision/24_restricted_zone_editor.png) | Interactive normalized polygon restricted zone editor (`/zones`). |
| [25_safety_rules.png](screenshots/final/computer-vision/25_safety_rules.png) | Per-camera safety rule configuration (`/rules`). |
| [26_annotation_studio.png](screenshots/final/computer-vision/26_annotation_studio.png) | HITL Annotation Studio (`/annotation-studio`, 30 queue items; pending external images untouched). |
| [27_movement_heatmaps.png](screenshots/final/computer-vision/27_movement_heatmaps.png) | Anonymous tracked-worker movement heatmaps (`/heatmaps`). |

---

## 5. Safety Management (`docs/screenshots/final/safety/`)
| File | Caption |
| --- | --- |
| [28_incident_center.png](screenshots/final/safety/28_incident_center.png) | Incident Center investigation feed (`/incidents`). |
| [29_incident_details.png](screenshots/final/safety/29_incident_details.png) | Incident `#33` detail pane with authenticated evidence snapshot and status timeline. |
| [31_violations.png](screenshots/final/safety/31_violations.png) | Paginated Violations Log (`36` total records with evidence thumbnails). |
| [32_analytics.png](screenshots/final/safety/32_analytics.png) | Safety analytics charts and live telemetry (`/analytics`). |
| [33_reports.png](screenshots/final/safety/33_reports.png) | Shift-wise CSV/PDF report generation interface (`/reports`). |

---

## 6. AI Engineering & Administration (`docs/screenshots/final/engineering/` & `administration/`)
| File | Caption |
| --- | --- |
| [34_model_insights.png](screenshots/final/engineering/34_model_insights.png) | Model Insights (`v1`/`v2`/`v3` comparison matrix, FP32 vs INT8, CPU & streaming benchmarks). |
| [36_training_curves.png](screenshots/final/engineering/36_training_curves.png) | Interactive Recharts training/validation curves and per-class evaluation table. |
| [38_telemetry.png](screenshots/final/engineering/38_telemetry.png) | Live runtime telemetry view (`/telemetry`). |
| [39_system_health.png](screenshots/final/engineering/39_system_health.png) | Microservice health diagnostics (`/health`). |
| [40_model_settings.png](screenshots/final/engineering/40_model_settings.png) | Inference Profile Management (`performance` / `balanced` active / `accuracy`), demo reset & retention. |
| [41_user_management.png](screenshots/final/administration/41_user_management.png) | RBAC user management (`/users`). |
| [42_audit_logs.png](screenshots/final/administration/42_audit_logs.png) | Append-only administrative audit logs (`/audit-logs`; no UPDATE/DELETE API endpoints). |

---

## 7. Responsive (`docs/screenshots/final/responsive/`)
| File | Caption |
| --- | --- |
| [44_tablet_dashboard.png](screenshots/final/responsive/44_tablet_dashboard.png) | Tablet dashboard (`768×1024`). |
| [45_mobile_navigation.png](screenshots/final/responsive/45_mobile_navigation.png) | Mobile navigation drawer (`390×844`). |
| [46_mobile_live_monitoring.png](screenshots/final/responsive/46_mobile_live_monitoring.png) | Mobile Live Monitoring (`390×844`). |
| [47_mobile_incidents.png](screenshots/final/responsive/47_mobile_incidents.png) | Mobile Incident Center (`390×844`). |
| [48_mobile_model_insights.png](screenshots/final/responsive/48_mobile_model_insights.png) | Mobile Model Insights (`390×844`). |

---

## Shared View & QA Disclosures
- **Shared IDs not duplicated**: `22_multi_camera_monitoring` shares `/cameras` (`23_camera_management.png`); `30_evidence_replay` shares `/incidents` detail pane (`29_incident_details.png`); `35_model_comparison` & `37_inference_benchmarks` appear inside `34_model_insights.png`; `43_settings` shares `40_model_settings.png`.
- **Minor UI Observation**: `/health` reported `Socket.IO WebSocket: DISCONNECTED` while the top-bar badge showed `WEBSOCKET LIVE` (a static health-endpoint indicator mismatch), and the Admin dashboard telemetry widget displayed `Unavailable` for CPU/Memory/Uptime when those host fields were absent.
- **Browser Upload Restriction**: Chrome DevTools MCP `upload_file` denied local file selection due to workspace-root sandboxing; `/detect` and `/video` were therefore captured in clean ready state. Backend inference endpoints (`POST /predict/image`, `POST /predict/video`) were verified separately via `e2e_pipeline_test.py`.
