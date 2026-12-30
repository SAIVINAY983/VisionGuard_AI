"""Verify Socket.IO real-time notifications and video violation cooldown deduplication."""

from __future__ import annotations

import os
import tempfile
import time
from pathlib import Path

import cv2
import httpx
import socketio

INFERENCE_URL = os.environ.get("INFERENCE_URL", "http://localhost:8001")
GATEWAY_URL = os.environ.get("GATEWAY_URL", "http://localhost:3001")
SAMPLE_IMG = Path(
    "data/construction-ppe/construction-ppe/images/val/source-ea0ae6faa6f33684ea285af1f6eae79c.jpg"
)


def main() -> int:
    received_created: list[dict] = []
    received_updated: list[dict] = []

    sio = socketio.Client()

    @sio.on("violation.created", namespace="/ws")
    def on_created(data):
        received_created.append(data)

    @sio.on("violation.updated", namespace="/ws")
    def on_updated(data):
        received_updated.append(data)

    sio.connect(GATEWAY_URL, namespaces=["/ws"], transports=["websocket", "polling"])
    time.sleep(0.5)

    with httpx.Client(timeout=30.0) as client:
        # 1. Trigger image inference -> expect real-time Socket.IO violation.created
        with SAMPLE_IMG.open("rb") as fh:
            r_img = client.post(
                f"{INFERENCE_URL}/predict/image",
                files={"file": (SAMPLE_IMG.name, fh, "image/jpeg")},
                data={"source_id": "ws-test-cam"},
            )
        r_img.raise_for_status()
        expected_v = len(r_img.json()["violations_triggered"])
        assert expected_v > 0

        for _ in range(20):
            if len(received_created) >= expected_v:
                break
            time.sleep(0.25)

        print(f"WebSocket violation.created events received: {len(received_created)} (expected >= {expected_v})")
        assert len(received_created) >= expected_v

        # 2. Update violation status -> expect real-time Socket.IO violation.updated
        vid = received_created[0]["id"]
        r_upd = client.patch(
            f"{GATEWAY_URL}/api/violations/{vid}/status",
            json={"status": "ACKNOWLEDGED", "changed_by": "ws-test", "note": "WS verify"},
        )
        r_upd.raise_for_status()
        for _ in range(20):
            if len(received_updated) >= 1:
                break
            time.sleep(0.2)
        print(f"WebSocket violation.updated events received: {len(received_updated)}")
        assert len(received_updated) >= 1
        assert received_updated[0]["status"] == "ACKNOWLEDGED"

        # 3. Video cooldown deduplication: 8 identical frames -> only 1 alert per track (<= 3 total, NOT 8*3=24)
        frame = cv2.imread(str(SAMPLE_IMG))
        assert frame is not None
        with tempfile.NamedTemporaryFile(suffix=".mp4", delete=False) as tf:
            tmp_vid = Path(tf.name)
        try:
            writer = cv2.VideoWriter(
                str(tmp_vid), cv2.VideoWriter_fourcc(*"mp4v"), 5.0, (frame.shape[1], frame.shape[0])
            )
            for _ in range(8):
                writer.write(frame)
            writer.release()

            with tmp_vid.open("rb") as fh:
                r_vid = client.post(
                    f"{INFERENCE_URL}/predict/video?frame_stride=1",
                    files={"file": ("dedup_clip.mp4", fh, "video/mp4")},
                    data={"source_id": "dedup-vid-01"},
                )
            assert r_vid.status_code == 202
            job_id = r_vid.json()["job_id"]
            for _ in range(40):
                r_job = client.get(f"{INFERENCE_URL}/jobs/{job_id}")
                r_job.raise_for_status()
                if r_job.json()["status"] in ("COMPLETED", "FAILED"):
                    break
                time.sleep(0.25)
            job_data = r_job.json()
            print(
                f"Video dedup test: frames={job_data['frames_processed']}, "
                f"detections={job_data['detections_total']}, "
                f"violations_emitted={job_data['violations_total']}"
            )
            assert job_data["status"] == "COMPLETED"
            assert job_data["frames_processed"] == 8
            # Without cooldown, 8 frames * 3 violations = 24 alerts; with 30s cooldown, <= 4 alerts
            assert job_data["violations_total"] <= 4
        finally:
            tmp_vid.unlink(missing_ok=True)

    sio.disconnect()
    print("WEBSOCKET & COOLDOWN DEDUPLICATION CHECKS PASSED!")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
