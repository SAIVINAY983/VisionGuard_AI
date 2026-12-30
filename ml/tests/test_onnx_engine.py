"""Unit tests for ONNX inference preprocessing, postprocessing, and bbox transforms."""

from __future__ import annotations

import sys
from pathlib import Path

import numpy as np
import pytest

PROJECT_ROOT = Path(__file__).resolve().parents[2]
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))

from ml.inference.onnx_engine import (
    DEFAULT_CLASS_NAMES,
    PPEInferenceEngine,
    letterbox,
    restore_boxes,
)


class _DummyIO:
    def __init__(self, name: str) -> None:
        self.name = name


class _DummySession:
    def get_inputs(self):
        return [_DummyIO("images")]

    def get_outputs(self):
        return [_DummyIO("output0")]

    def run(self, output_names, feed_dict):
        # Return empty-confidence tensor (1, 16, 10)
        return [np.zeros((1, 4 + len(DEFAULT_CLASS_NAMES), 10), dtype=np.float32)]


@pytest.fixture()
def engine(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> PPEInferenceEngine:
    dummy_model = tmp_path / "dummy.onnx"
    dummy_model.write_bytes(b"onnx-placeholder")
    monkeypatch.setattr(
        "ml.inference.onnx_engine.ort.InferenceSession",
        lambda *args, **kwargs: _DummySession(),
    )
    return PPEInferenceEngine(dummy_model, conf_threshold=0.5, iou_threshold=0.45)


def test_letterbox_preserves_aspect_ratio_landscape() -> None:
    img = np.zeros((720, 1280, 3), dtype=np.uint8)
    padded, ratio, (dw, dh) = letterbox(img, new_shape=(640, 640))
    assert padded.shape == (640, 640, 3)
    assert np.isclose(ratio, 0.5)
    assert np.isclose(dw, 0.0)
    assert np.isclose(dh, 140.0)


def test_letterbox_preserves_aspect_ratio_portrait() -> None:
    img = np.zeros((1000, 500, 3), dtype=np.uint8)
    padded, ratio, (dw, dh) = letterbox(img, new_shape=(640, 640))
    assert padded.shape == (640, 640, 3)
    assert np.isclose(ratio, 0.64)
    assert np.isclose(dw, 160.0)
    assert np.isclose(dh, 0.0)


def test_restore_boxes_round_trip_and_clamping() -> None:
    orig_shape = (720, 1280)
    img = np.zeros((720, 1280, 3), dtype=np.uint8)
    _, ratio, pad = letterbox(img, new_shape=(640, 640))

    # Box in letterboxed 640x640 space: x=[50, 250], y=[190, 390]
    # Subtracting dh=140 and dividing by ratio=0.5 -> x=[100, 500], y=[100, 500]
    boxes = np.array([[50.0, 190.0, 250.0, 390.0], [-10.0, 0.0, 700.0, 700.0]])
    restored = restore_boxes(boxes, ratio, pad, orig_shape)

    assert np.allclose(restored[0], [100.0, 100.0, 500.0, 500.0], atol=1e-3)
    # Clamped to [0, orig_w] and [0, orig_h]
    assert restored[1, 0] == 0.0
    assert restored[1, 1] == 0.0
    assert restored[1, 2] == 1280.0
    assert restored[1, 3] == 720.0


def test_preprocess_output_shape_dtype_and_range(engine: PPEInferenceEngine) -> None:
    bgr = np.full((480, 640, 3), 255, dtype=np.uint8)
    tensor, ratio, pad = engine.preprocess(bgr)
    assert tensor.shape == (1, 3, 640, 640)
    assert tensor.dtype == np.float32
    assert np.isclose(tensor.max(), 1.0)
    assert np.isclose(ratio, 1.0)
    assert pad == (0.0, 80.0)


def test_postprocess_confidence_filtering_and_nms(engine: PPEInferenceEngine) -> None:
    # Build synthetic YOLO output (1, 16, 3): 4 bbox coords + 12 classes
    raw = np.zeros((1, 4 + len(DEFAULT_CLASS_NAMES), 3), dtype=np.float32)

    # Anchor 0: helmet (class 0), high conf 0.90, box centered at (320, 320), size 100x100
    raw[0, :4, 0] = [320.0, 320.0, 100.0, 100.0]
    raw[0, 4 + 0, 0] = 0.90

    # Anchor 1: overlapping helmet (class 0), lower conf 0.75 -> should be suppressed by NMS
    raw[0, :4, 1] = [322.0, 322.0, 100.0, 100.0]
    raw[0, 4 + 0, 1] = 0.75

    # Anchor 2: no_vest (class 11), below threshold 0.30 -> should be filtered out
    raw[0, :4, 2] = [100.0, 100.0, 50.0, 50.0]
    raw[0, 4 + 11, 2] = 0.30

    dets = engine.postprocess(raw, ratio=1.0, pad=(0.0, 0.0), orig_shape=(640, 640))
    assert len(dets) == 1
    assert dets[0].class_id == 0
    assert dets[0].class_name == "helmet"
    assert np.isclose(dets[0].confidence, 0.90)
    assert np.allclose(dets[0].bbox_xyxy, [270.0, 270.0, 370.0, 370.0], atol=1e-3)


def test_predict_image_returns_timing_breakdown(engine: PPEInferenceEngine) -> None:
    img = np.zeros((480, 640, 3), dtype=np.uint8)
    result = engine.predict_image(img)
    assert result.detections == []
    assert result.image_shape == (480, 640)
    assert result.preprocess_ms >= 0.0
    assert result.inference_ms >= 0.0
    assert result.postprocess_ms >= 0.0
    assert result.total_ms >= result.inference_ms
