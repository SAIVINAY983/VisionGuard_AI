"""Real-model integration tests for PPEInferenceEngine (image and video)."""

from __future__ import annotations

import sys
from pathlib import Path

import cv2
import numpy as np
import pytest

PROJECT_ROOT = Path(__file__).resolve().parents[2]
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))

from ml.inference.onnx_engine import PPEInferenceEngine

ONNX_MODEL = PROJECT_ROOT / "ml" / "models" / "best.onnx"
VAL_DIR = PROJECT_ROOT / "data" / "construction-ppe" / "construction-ppe" / "images" / "val"


@pytest.mark.skipif(not ONNX_MODEL.exists(), reason="Trained ONNX model not present")
def test_real_onnx_model_image_inference() -> None:
    sample_img = next(VAL_DIR.glob("*.jpg"), None)
    if sample_img is None:
        pytest.skip("Validation images not present")

    engine = PPEInferenceEngine(ONNX_MODEL, conf_threshold=0.25, iou_threshold=0.45)
    result = engine.predict_image(sample_img)

    h, w = result.image_shape
    assert h > 0 and w > 0
    assert result.total_ms > 0
    assert len(result.detections) > 0, "Expected at least one PPE/Person detection on val image"

    for det in result.detections:
        assert 0 <= det.class_id < 12
        assert 0.25 <= det.confidence <= 1.0
        x1, y1, x2, y2 = det.bbox_xyxy
        assert 0.0 <= x1 < x2 <= w
        assert 0.0 <= y1 < y2 <= h


@pytest.mark.skipif(not ONNX_MODEL.exists(), reason="Trained ONNX model not present")
def test_real_onnx_model_video_inference(tmp_path: Path) -> None:
    sample_img = next(VAL_DIR.glob("*.jpg"), None)
    if sample_img is None:
        pytest.skip("Validation images not present")

    frame = cv2.imread(str(sample_img))
    assert frame is not None
    h, w = frame.shape[:2]

    in_video = tmp_path / "test_in.mp4"
    out_video = tmp_path / "test_out.mp4"
    writer = cv2.VideoWriter(str(in_video), cv2.VideoWriter_fourcc(*"mp4v"), 5.0, (w, h))
    for _ in range(3):
        writer.write(frame)
    writer.release()

    engine = PPEInferenceEngine(ONNX_MODEL, conf_threshold=0.25, iou_threshold=0.45)
    results = engine.predict_video(in_video, output_path=out_video, max_frames=3)

    assert len(results) == 3
    assert out_video.exists() and out_video.stat().st_size > 0
