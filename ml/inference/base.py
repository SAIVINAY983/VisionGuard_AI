"""Common object-oriented inference interface for VisionGuard AI."""

from __future__ import annotations

from abc import ABC, abstractmethod
from dataclasses import dataclass
from pathlib import Path
from typing import Optional, Sequence

import cv2
import numpy as np

DEFAULT_CLASS_NAMES: tuple[str, ...] = (
    "helmet",
    "gloves",
    "vest",
    "boots",
    "goggles",
    "Person",
    "no_helmet",
    "no_goggle",
    "no_gloves",
    "no_boots",
    "forklift",
    "no_vest",
)


@dataclass(frozen=True)
class Detection:
    """Single object detection in original image pixel coordinates."""

    class_id: int
    class_name: str
    confidence: float
    bbox_xyxy: tuple[float, float, float, float]


@dataclass(frozen=True)
class InferenceResult:
    """Inference output with stage-level latency breakdown."""

    detections: list[Detection]
    preprocess_ms: float
    inference_ms: float
    postprocess_ms: float
    total_ms: float
    image_shape: tuple[int, int]


class BasePPEInferenceEngine(ABC):
    """Abstract base class for PyTorch and ONNX Runtime PPE inference engines."""

    backend_name: str = "base"

    def __init__(
        self,
        model_path: str | Path,
        conf_threshold: float = 0.25,
        iou_threshold: float = 0.45,
        input_size: tuple[int, int] = (640, 640),
        class_names: Sequence[str] = DEFAULT_CLASS_NAMES,
    ) -> None:
        self.model_path = Path(model_path)
        if not self.model_path.exists():
            raise FileNotFoundError(f"Model not found: {self.model_path}")
        self.conf_threshold = float(conf_threshold)
        self.iou_threshold = float(iou_threshold)
        self.input_size = (int(input_size[0]), int(input_size[1]))
        self.class_names = tuple(class_names)

    @abstractmethod
    def predict_image(
        self,
        image: str | Path | np.ndarray,
        conf_threshold: Optional[float] = None,
        iou_threshold: Optional[float] = None,
    ) -> InferenceResult:
        """Run end-to-end inference on an image path or BGR numpy array."""

    def predict_video(
        self,
        video_path: str | Path,
        output_path: Optional[str | Path] = None,
        max_frames: Optional[int] = None,
        frame_stride: int = 1,
        conf_threshold: Optional[float] = None,
        iou_threshold: Optional[float] = None,
    ) -> list[InferenceResult]:
        """Run sampled frame-by-frame inference on a video file."""
        cap = cv2.VideoCapture(str(video_path))
        if not cap.isOpened():
            raise RuntimeError(f"Failed to open video: {video_path}")

        writer: Optional[cv2.VideoWriter] = None
        if output_path is not None:
            fps = (cap.get(cv2.CAP_PROP_FPS) or 25.0) / max(1, frame_stride)
            width = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH))
            height = int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT))
            fourcc = cv2.VideoWriter_fourcc(*"mp4v")
            writer = cv2.VideoWriter(str(output_path), fourcc, max(1.0, fps), (width, height))

        results: list[InferenceResult] = []
        raw_idx = 0
        processed = 0
        try:
            while True:
                if max_frames is not None and processed >= max_frames:
                    break
                ok, frame = cap.read()
                if not ok:
                    break
                if raw_idx % max(1, frame_stride) == 0:
                    res = self.predict_image(
                        frame,
                        conf_threshold=conf_threshold,
                        iou_threshold=iou_threshold,
                    )
                    results.append(res)
                    if writer is not None:
                        writer.write(self.draw_detections(frame, res.detections))
                    processed += 1
                raw_idx += 1
        finally:
            cap.release()
            if writer is not None:
                writer.release()
        return results

    def model_info(self) -> dict[str, object]:
        """Return metadata describing the loaded model and configuration."""
        return {
            "backend": self.backend_name,
            "model_path": str(self.model_path),
            "model_size_mb": round(self.model_path.stat().st_size / (1024 * 1024), 3),
            "input_size": list(self.input_size),
            "conf_threshold": self.conf_threshold,
            "iou_threshold": self.iou_threshold,
            "num_classes": len(self.class_names),
            "class_names": list(self.class_names),
        }

    @staticmethod
    def draw_detections(
        bgr_image: np.ndarray, detections: Sequence[Detection]
    ) -> np.ndarray:
        """Render bounding boxes and labels onto a copy of a BGR image."""
        canvas = bgr_image.copy()
        for det in detections:
            x1, y1, x2, y2 = (int(round(v)) for v in det.bbox_xyxy)
            is_violation = det.class_name.startswith("no_")
            color = (0, 0, 255) if is_violation else (46, 204, 113)
            cv2.rectangle(canvas, (x1, y1), (x2, y2), color, 2)
            label = f"{det.class_name} {det.confidence:.2f}"
            cv2.putText(
                canvas,
                label,
                (x1, max(y1 - 6, 12)),
                cv2.FONT_HERSHEY_SIMPLEX,
                0.5,
                color,
                1,
                cv2.LINE_AA,
            )
        return canvas
