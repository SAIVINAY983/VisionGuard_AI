"""End-to-end integration test for VisionGuard AI Docker Compose pipeline."""

from __future__ import annotations

import json
import sys
import tempfile
import time
from pathlib import Path

import cv2
import httpx

import os

INFERENCE_URL = os.environ.get("INFERENCE_URL", "http://localhost:8001")
GATEWAY_URL = os.environ.get("GATEWAY_URL", "http://localhost:3001")
SAMPLE_IMG = Path(
    "data/construction-ppe/construction-ppe/images/val/source-ea0ae6faa6f33684ea285af1f6eae79c.jpg"
)


def main() -> int:
    with httpx.Client(timeout=30.0) as client:
        # 1. Health & readiness checks
        r = client.get(f"{INFERENCE_URL}/ready")
        r.raise_for_status()
        print("Inference ready:", r.json())

        r = client.get(f"{GATEWAY_URL}/api/health")
        r.raise_for_status()
        print("Gateway health:", r.json())

        r = client.get(f"{GATEWAY_URL}/api/system/status")
        r.raise_for_status()
        sys_status = r.json()
        print("System status:", json.dumps(sys_status, indent=2))
        assert sys_status["database"]["connected"] is True
        assert sys_status["kafka"]["connected"] is True

        # 2. Image inference -> Kafka -> NestJS -> PostgreSQL
        assert SAMPLE_IMG.exists(), f"Missing sample image: {SAMPLE_IMG}"
        with SAMPLE_IMG.open("rb") as fh:
            r_img = client.post(
                f"{INFERENCE_URL}/predict/image",
                files={"file": (SAMPLE_IMG.name, fh, "image/jpeg")},
                data={"source_id": "e2e-cam-01"},
            )
        r_img.raise_for_status()
        img_res = r_img.json()
        print(
            f"Image inference: detections={len(img_res['detections'])}, "
            f"violations={len(img_res['violations_triggered'])}, "
            f"total_ms={img_res['total_ms']}"
        )
        assert len(img_res["detections"]) > 0

        # Wait for Kafka -> NestJS -> PostgreSQL persistence
        violations = []
        for _ in range(20):
            r_v = client.get(f"{GATEWAY_URL}/api/violations?source_id=e2e-cam-01&limit=20")
            r_v.raise_for_status()
            violations = r_v.json()["data"]
            if len(violations) >= len(img_res["violations_triggered"]) and len(violations) > 0:
                break
            time.sleep(0.5)

        print(f"Persisted violations for e2e-cam-01: {len(violations)}")
        assert len(violations) > 0, "Expected violations persisted via Kafka -> PostgreSQL"

        # 3. Violation status workflow (OPEN -> ACKNOWLEDGED -> RESOLVED)
        r_login = client.post(
            f"{GATEWAY_URL}/api/auth/login",
            json={"email": "officer@visionguard.local", "password": "Officer@VisionGuard1"},
        )
        r_login.raise_for_status()
        auth_headers = {"Authorization": f"Bearer {r_login.json()['access_token']}"}
        vid = violations[0]["id"]
        for next_status in ("ACKNOWLEDGED", "RESOLVED"):
            r_upd = client.patch(
                f"{GATEWAY_URL}/api/violations/{vid}/status",
                json={"status": next_status, "changed_by": "e2e-test", "note": f"E2E {next_status}"},
                headers=auth_headers,
            )
            r_upd.raise_for_status()
            assert r_upd.json()["status"] == next_status

        r_detail = client.get(f"{GATEWAY_URL}/api/violations/{vid}")
        r_detail.raise_for_status()
        assert r_detail.json()["status"] == "RESOLVED"
        assert len(r_detail.json()["history"]) >= 3
        print(f"Violation #{vid} status history verified ({len(r_detail.json()['history'])} entries)")

        # 4. Analytics endpoints
        r_sum = client.get(f"{GATEWAY_URL}/api/analytics/summary")
        r_sum.raise_for_status()
        print("Analytics summary:", r_sum.json())
        assert r_sum.json()["total_detection_events"] >= 1
        assert r_sum.json()["total_violations"] >= 1

        r_tr = client.get(f"{GATEWAY_URL}/api/analytics/trends?hours=24")
        r_tr.raise_for_status()
        assert "points" in r_tr.json()

        # 5. Video inference job end-to-end
        frame = cv2.imread(str(SAMPLE_IMG))
        assert frame is not None
        with tempfile.NamedTemporaryFile(suffix=".mp4", delete=False) as tf:
            tmp_vid = Path(tf.name)
        try:
            writer = cv2.VideoWriter(
                str(tmp_vid), cv2.VideoWriter_fourcc(*"mp4v"), 5.0, (frame.shape[1], frame.shape[0])
            )
            for _ in range(4):
                writer.write(frame)
            writer.release()

            with tmp_vid.open("rb") as fh:
                r_vid = client.post(
                    f"{INFERENCE_URL}/predict/video?frame_stride=2",
                    files={"file": ("e2e_clip.mp4", fh, "video/mp4")},
                    data={"source_id": "e2e-vid-01"},
                )
            assert r_vid.status_code == 202
            job_id = r_vid.json()["job_id"]
            for _ in range(40):
                r_job = client.get(f"{INFERENCE_URL}/jobs/{job_id}")
                r_job.raise_for_status()
                if r_job.json()["status"] in ("COMPLETED", "FAILED"):
                    break
                time.sleep(0.25)
            assert r_job.json()["status"] == "COMPLETED"
            assert r_job.json()["frames_processed"] == 2
            print("Video job completed:", r_job.json())
        finally:
            tmp_vid.unlink(missing_ok=True)

    print("\nALL E2E PIPELINE CHECKS PASSED!")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
