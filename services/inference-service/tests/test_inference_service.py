"""Tests for ViolationDetector (temporal confirmation + deduplication) and FastAPI endpoints."""

from __future__ import annotations

import io
import os
import sys
import time
from pathlib import Path

import cv2
import numpy as np
import pytest
from fastapi.testclient import TestClient

REPO_ROOT = Path(__file__).resolve().parents[3]
SERVICE_DIR = Path(__file__).resolve().parents[1]
for p in (str(REPO_ROOT), str(SERVICE_DIR)):
    if p not in sys.path:
        sys.path.insert(0, p)

from ml.inference.base import Detection
from app.kafka_producer import build_kafka_client_config
from app.violation_detector import ViolationDetector


def test_build_kafka_client_config_plaintext_and_sasl_ssl() -> None:
    plain = build_kafka_client_config(brokers="kafka:9092")
    assert plain["bootstrap.servers"] == "kafka:9092"
    assert "security.protocol" not in plain

    sasl = build_kafka_client_config(
        brokers="broker.aivencloud.com:26926",
        security_protocol="SASL_SSL",
        sasl_mechanism="SCRAM-SHA-256",
        sasl_username="avnadmin",
        sasl_password="test-placeholder-value",
        ssl_ca_location="/tmp/ca.pem",
    )
    assert sasl["security.protocol"] == "SASL_SSL"
    assert sasl["enable.ssl.certificate.verification"] is True
    assert sasl["sasl.mechanism"] == "SCRAM-SHA-256"
    assert sasl["sasl.username"] == "avnadmin"
    assert sasl["ssl.ca.location"] == "/tmp/ca.pem"


def test_violation_detector_temporal_confirmation_and_cooldown(tmp_path: Path) -> None:
    vd = ViolationDetector(
        confidence_threshold=0.35,
        temporal_confirm_frames=2,
        cooldown_seconds=30.0,
        dedup_iou_threshold=0.35,
        evidence_dir=tmp_path,
    )
    det_no_helmet = Detection(
        class_id=6,
        class_name="no_helmet",
        confidence=0.82,
        bbox_xyxy=(100.0, 50.0, 150.0, 100.0),
    )
    det_helmet = Detection(
        class_id=0,
        class_name="helmet",
        confidence=0.90,
        bbox_xyxy=(200.0, 50.0, 250.0, 100.0),
    )
    frame = np.zeros((200, 300, 3), dtype=np.uint8)

    # Frame 0: only 1st hit -> should NOT emit alert yet
    alerts0 = vd.evaluate_frame(
        "cam-1", [det_no_helmet, det_helmet], frame_index=0, frame_bgr=frame, now_monotonic=10.0
    )
    assert alerts0 == []

    # Frame 1: 2nd consecutive hit -> SHOULD emit alert and save evidence
    alerts1 = vd.evaluate_frame(
        "cam-1", [det_no_helmet, det_helmet], frame_index=1, frame_bgr=frame, now_monotonic=11.0
    )
    assert len(alerts1) == 1
    assert alerts1[0].violation_class == "no_helmet"
    assert alerts1[0].evidence_image_path is not None
    assert Path(alerts1[0].evidence_image_path).exists()

    # Frame 2 (within 30s cooldown): same box -> suppressed by deduplication
    alerts2 = vd.evaluate_frame(
        "cam-1", [det_no_helmet], frame_index=2, frame_bgr=frame, now_monotonic=12.0
    )
    assert alerts2 == []

    # Frame 3 (after 30s cooldown): emits again
    alerts3 = vd.evaluate_frame(
        "cam-1", [det_no_helmet], frame_index=3, frame_bgr=frame, now_monotonic=45.0
    )
    assert len(alerts3) == 1


def test_violation_detector_ignores_non_primary_classes() -> None:
    vd = ViolationDetector(confidence_threshold=0.35, temporal_confirm_frames=1)
    dets = [
        Detection(1, "gloves", 0.9, (10, 10, 30, 30)),
        Detection(7, "no_goggle", 0.9, (40, 40, 60, 60)),
        Detection(5, "Person", 0.95, (0, 0, 100, 200)),
    ]
    alerts = vd.evaluate_frame("cam-2", dets, frame_index=0, is_single_image=True)
    assert alerts == []


@pytest.mark.skipif(
    not (REPO_ROOT / "ml" / "models" / "best.onnx").exists(),
    reason="Trained ONNX model not present",
)
def test_fastapi_endpoints_with_real_model(monkeypatch: pytest.MonkeyPatch, tmp_path: Path) -> None:
    monkeypatch.setenv("KAFKA_ENABLED", "false")
    monkeypatch.setenv("INFERENCE_BACKEND", "onnx")
    monkeypatch.setenv("ONNX_MODEL_PATH", str(REPO_ROOT / "ml" / "models" / "best.onnx"))
    monkeypatch.setenv("EVIDENCE_DIR", str(tmp_path / "evidence"))

    # Reload settings with monkeypatched env
    from app import config, main

    config.settings = config.Settings()
    main.settings = config.settings

    val_img = next((REPO_ROOT / "data" / "construction-ppe" / "construction-ppe" / "images" / "val").glob("*.jpg"))
    with TestClient(main.app) as client:
        r_health = client.get("/health")
        assert r_health.status_code == 200
        assert r_health.json()["status"] == "ok"

        r_ready = client.get("/ready")
        assert r_ready.status_code == 200
        assert r_ready.json()["ready"] is True

        r_info = client.get("/model/info")
        assert r_info.status_code == 200
        assert r_info.json()["backend"] == "onnx"
        assert r_info.json()["num_classes"] == 12

        with val_img.open("rb") as fh:
            r_img = client.post(
                "/predict/image?include_annotated=true",
                files={"file": (val_img.name, fh, "image/jpeg")},
                data={"source_id": "test-cam-01"},
            )
        assert r_img.status_code == 200
        body = r_img.json()
        assert body["backend"] == "onnx"
        assert len(body["detections"]) > 0
        assert body["annotated_image_base64"] is not None

        # Create short 4-frame MP4 and test async video endpoint + polling
        frame = cv2.imread(str(val_img))
        vid_path = tmp_path / "clip.mp4"
        writer = cv2.VideoWriter(
            str(vid_path), cv2.VideoWriter_fourcc(*"mp4v"), 5.0, (frame.shape[1], frame.shape[0])
        )
        for _ in range(4):
            writer.write(frame)
        writer.release()

        with vid_path.open("rb") as fh:
            r_vid = client.post(
                "/predict/video?frame_stride=2",
                files={"file": ("clip.mp4", fh, "video/mp4")},
                data={"source_id": "test-vid-01"},
            )
        assert r_vid.status_code == 202
        job_id = r_vid.json()["job_id"]

        for _ in range(30):
            r_job = client.get(f"/jobs/{job_id}")
            assert r_job.status_code == 200
            if r_job.json()["status"] in ("COMPLETED", "FAILED"):
                break
            time.sleep(0.1)

        assert r_job.json()["status"] == "COMPLETED"
        assert r_job.json()["frames_processed"] == 2

        r_metrics = client.get("/metrics")
        assert r_metrics.status_code == 200
        assert r_metrics.json()["images_processed"] >= 1
        assert r_metrics.json()["video_frames_processed"] >= 2
