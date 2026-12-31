# VisionGuard AI — Troubleshooting Guide

## 1. Docker & Port Conflicts
- **Symptom**: `Bind for 0.0.0.0:5432` (or `9092`, `3001`, `8001`, `5173`) already allocated.
- **Fix**: Set non-conflicting host ports in `.env`:
  ```env
  POSTGRES_HOST_PORT=15432
  KAFKA_HOST_PORT=19092
  GATEWAY_HOST_PORT=13001
  INFERENCE_HOST_PORT=18001
  WEB_HOST_PORT=15173
  ```
  Run with a separate project name if running side-by-side:
  `docker compose -p vg_clean -f infra/docker/docker-compose.yml up -d --build`

## 2. Missing Model Weights (`503 Model not loaded`)
- **Symptom**: `inference-service` fails health check with `Model weights not found`.
- **Fix**: Run `py ml/scripts/acquire_models.py` (or `--source-dir <path>` / `--source-zip <url_or_path>`) to verify `ml/models/best.onnx`, `ml/models/best.pt`, and versioned subdirectories match SHA-256 checksums in `ml/models/manifest.json`.

## 3. `401 Unauthorized` on Evidence Images or WebSocket
- **Cause**: `EVIDENCE_AUTH_REQUIRED=true` and `WS_AUTH_REQUIRED=true` are enabled by default.
- **Fix**: Sign in at `/login` so the frontend attaches `?token=<jwt>` to evidence URLs and `auth: { token }` to Socket.IO `/ws`. Ensure `JWT_SECRET` matches across `inference-service` and `api-gateway`.

## 4. `409 Conflict` When Switching Models
- **Cause**: `ModelManager` blocks atomic model replacement while a video job is `QUEUED` or `PROCESSING`.
- **Fix**: Wait for active video jobs on `/video` to reach `COMPLETED` before switching profiles on `/settings`.

## 5. `400 Blocked unsafe RTSP host/IP`
- **Cause**: DNS-resolved IPv4/IPv6 SSRF protection blocks loopback (`127.0.0.1`, `::1`), link-local (`169.254.169.254`, `fe80::/10`), and unresolvable hosts.
- **Fix**: Use a valid routable RTSP host, or for local-only testing use `simulated_video` (`data/samples/sample_site_walkthrough.mp4`) or browser webcam (`webcam_ws`).
