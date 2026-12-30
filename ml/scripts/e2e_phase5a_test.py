"""Live E2E verification for Phase 5A: Cameras, Zones, Rules, WS Binary Stream, Incidents, Telemetry."""

from __future__ import annotations

import json
import time
from pathlib import Path

import httpx
from websockets.sync.client import connect as ws_connect

WEB_URL = "http://localhost:5173"
GATEWAY_URL = "http://localhost:3001"
SAMPLE_IMG = Path(
    "data/construction-ppe/construction-ppe/images/val/source-ea0ae6faa6f33684ea285af1f6eae79c.jpg"
)


def main() -> int:
    with httpx.Client(timeout=20.0) as client:
        # 1. Register camera in PostgreSQL via NestJS
        r_cam = client.post(
            f"{GATEWAY_URL}/api/cameras",
            json={
                "camera_id": "e2e-ws-cam",
                "name": "E2E Webcam",
                "industrial_zone": "Dock B",
                "source_type": "webcam_ws",
                "target_fps": 4.0,
            },
        )
        r_cam.raise_for_status()
        assert r_cam.json()["camera_id"] == "e2e-ws-cam"
        print("Camera registered:", r_cam.json()["camera_id"])

        # 2. Create restricted zone & sync to FastAPI
        r_zone = client.post(
            f"{GATEWAY_URL}/api/zones",
            json={
                "zone_id": "e2e-zone-1",
                "camera_id": "e2e-ws-cam",
                "name": "E2E Crane Zone",
                "polygon": [[0.05, 0.05], [0.95, 0.05], [0.95, 0.95], [0.05, 0.95]],
                "enabled": True,
                "cooldown_seconds": 30.0,
            },
        )
        r_zone.raise_for_status()
        print("Restricted zone saved:", r_zone.json()["zone_id"])

        # 3. Configure safety rule & sync to FastAPI
        r_rule = client.put(
            f"{GATEWAY_URL}/api/rules/e2e-ws-cam",
            json={
                "helmet_required": True,
                "vest_required": True,
                "restricted_zone_enabled": True,
                "confidence_threshold": 0.35,
                "cooldown_seconds": 30.0,
                "severity": "CRITICAL",
            },
        )
        r_rule.raise_for_status()
        print("Safety rule saved:", r_rule.json()["rule_id"])

        # 4. Send 2 binary JPEG frames via Nginx /inference/ws/stream/e2e-ws-cam
        img_bytes = SAMPLE_IMG.read_bytes()
        with ws_connect("ws://localhost:5173/inference/ws/stream/e2e-ws-cam") as ws:
            for seq in (1, 2):
                ws.send(img_bytes)
                msg = json.loads(ws.recv())
                assert msg["dropped"] is False
                assert len(msg["detections"]) > 0
                print(
                    f"WS frame {seq}: dets={len(msg['detections'])}, "
                    f"active_tracks={msg['stats']['active_tracks']}, "
                    f"violations={len(msg['violations'])}, "
                    f"zone_events={len(msg.get('zone_events', []))}"
                )

        # 5. Verify telemetry endpoint
        time.sleep(1.0)
        r_tel = client.get(f"{GATEWAY_URL}/api/telemetry")
        r_tel.raise_for_status()
        tel = r_tel.json()
        assert tel["inference"]["active_camera_count"] >= 1
        assert tel["inference"]["total_active_tracks"] >= 1
        print("Telemetry verified: active_cameras =", tel["inference"]["active_camera_count"],
              "active_tracks =", tel["inference"]["total_active_tracks"])

        # 6. Verify violations from e2e-ws-cam persisted via Kafka -> PostgreSQL
        r_viol = client.get(f"{GATEWAY_URL}/api/violations?source_id=e2e-ws-cam&limit=10")
        r_viol.raise_for_status()
        print("Persisted e2e-ws-cam violations:", len(r_viol.json()["data"]))
        assert len(r_viol.json()["data"]) > 0

    print("\nALL PHASE 5A E2E CHECKS PASSED!")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
