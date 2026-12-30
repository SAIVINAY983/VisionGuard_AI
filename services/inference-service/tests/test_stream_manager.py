"""Tests for CameraStreamManager, backpressure, SSRF validation, reconnection, and WS stream."""

from __future__ import annotations

import asyncio
import sys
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

from app.config import Settings
from app.kafka_producer import VisionGuardKafkaProducer
from app.stream_manager import (
    CameraStreamConfig,
    CameraStreamManager,
    sanitize_uri,
    validate_source_config,
)
from app.violation_detector import ViolationDetector


def test_source_validation_blocks_ssrf_and_redacts_credentials() -> None:
    with pytest.raises(ValueError):
        validate_source_config("rtsp", "rtsp://169.254.169.254/live")
    with pytest.raises(ValueError):
        validate_source_config("rtsp", "http://example.com/stream")
    with pytest.raises(ValueError):
        validate_source_config("simulated_video", "/etc/passwd")

    redacted = sanitize_uri("rtsp://admin:secret123@192.168.1.50:554/stream1")
    assert "secret123" not in (redacted or "")
    assert "admin" not in (redacted or "")


def test_stream_manager_backpressure_and_reconnection(tmp_path: Path) -> None:
    class _FakeEngine:
        backend_name = "fake"

        def predict_image(self, bgr, conf_threshold=None, iou_threshold=None):
            from ml.inference.base import InferenceResult

            return InferenceResult([], 1.0, 2.0, 0.5, 3.5, (bgr.shape[0], bgr.shape[1]))

    class _FailingCapture:
        def __init__(self, _src):
            pass

        def isOpened(self):
            return False

        def release(self):
            pass

    async def _run():
        cfg = Settings(kafka_enabled=False, evidence_dir=str(tmp_path))
        mgr = CameraStreamManager(
            engine=_FakeEngine(),  # type: ignore[arg-type]
            violation_detector=ViolationDetector(evidence_dir=tmp_path),
            kafka_producer=VisionGuardKafkaProducer("localhost:9092", enabled=False),
            settings=cfg,
            capture_factory=_FailingCapture,
        )
        mgr.register_stream(
            CameraStreamConfig(
                camera_id="rtsp-test",
                name="RTSP Test",
                source_type="rtsp",
                source_uri="rtsp://192.168.1.10:554/ch1",
            )
        )
        st = await mgr.start_stream("rtsp-test")
        await asyncio.sleep(0.15)
        assert st.status == "RECONNECTING"
        assert st.reconnect_attempts >= 1
        await mgr.stop_stream("rtsp-test")
        assert st.status == "STOPPED"

        # Test backpressure when worker is marked busy
        mgr.register_stream(
            CameraStreamConfig(camera_id="ws-bp", name="WS BP", source_type="webcam_ws")
        )
        ws_st = mgr._streams["ws-bp"]
        ws_st._busy = True
        img = np.zeros((100, 100, 3), dtype=np.uint8)
        ok, buf = cv2.imencode(".jpg", img)
        assert ok
        r1 = await mgr.process_ws_frame("ws-bp", buf.tobytes(), 1)
        r2 = await mgr.process_ws_frame("ws-bp", buf.tobytes(), 2)
        assert r1["dropped"] is True
        assert r2["dropped"] is True
        assert ws_st.dropped_frames >= 1
        await mgr.shutdown()

    asyncio.run(_run())


@pytest.mark.skipif(
    not (REPO_ROOT / "ml" / "models" / "best.onnx").exists(),
    reason="Trained ONNX model not present",
)
def test_websocket_binary_frame_inference(monkeypatch: pytest.MonkeyPatch, tmp_path: Path) -> None:
    monkeypatch.setenv("KAFKA_ENABLED", "false")
    monkeypatch.setenv("INFERENCE_BACKEND", "onnx")
    monkeypatch.setenv("ONNX_MODEL_PATH", str(REPO_ROOT / "ml" / "models" / "best.onnx"))
    monkeypatch.setenv("EVIDENCE_DIR", str(tmp_path / "evidence"))

    from app import config, main

    config.settings = config.Settings()
    main.settings = config.settings

    val_img = next((REPO_ROOT / "data" / "construction-ppe" / "construction-ppe" / "images" / "val").glob("*.jpg"))
    raw_bytes = val_img.read_bytes()

    with TestClient(main.app) as client:
        with client.websocket_connect("/ws/stream/test-ws-cam") as ws:
            ws.send_bytes(raw_bytes)
            msg = ws.receive_json()
            assert msg["camera_id"] == "test-ws-cam"
            assert msg["dropped"] is False
            assert len(msg["detections"]) > 0
            assert msg["stats"]["frames_processed"] == 1
