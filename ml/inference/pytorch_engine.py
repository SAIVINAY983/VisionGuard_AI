"""PyTorch (Ultralytics) CPU inference engine implementing BasePPEInferenceEngine."""

from __future__ import annotations

import time
from pathlib import Path
from typing import Optional, Sequence

import cv2
import numpy as np

from ml.inference.base import (
    DEFAULT_CLASS_NAMES,
    BasePPEInferenceEngine,
    Detection,
    InferenceResult,
)


class PyTorchInferenceEngine(BasePPEInferenceEngine):
    """CPU-compatible Ultralytics PyTorch inference engine."""

    backend_name = "pytorch"

    def __init__(
        self,
        model_path: str | Path,
        conf_threshold: float = 0.25,
        iou_threshold: float = 0.45,
        input_size: tuple[int, int] = (640, 640),
        class_names: Sequence[str] = DEFAULT_CLASS_NAMES,
        device: str = "cpu",
    ) -> None:
        super().__init__(
            model_path=model_path,
            conf_threshold=conf_threshold,
            iou_threshold=iou_threshold,
            input_size=input_size,
            class_names=class_names,
        )
        from ultralytics import YOLO

        self.device = device
        self.model = YOLO(str(self.model_path))

    def predict_image(
        self,
        image: str | Path | np.ndarray,
        conf_threshold: Optional[float] = None,
        iou_threshold: Optional[float] = None,
    ) -> InferenceResult:
        t0 = time.perf_counter()
        if isinstance(image, (str, Path)):
            bgr = cv2.imread(str(image))
            if bgr is None:
                raise RuntimeError(f"Failed to load image: {image}")
        else:
            bgr = image

        conf = self.conf_threshold if conf_threshold is None else float(conf_threshold)
        iou = self.iou_threshold if iou_threshold is None else float(iou_threshold)
        orig_shape = (bgr.shape[0], bgr.shape[1])

        preds = self.model.predict(
            source=bgr,
            imgsz=self.input_size[0],
            conf=conf,
            iou=iou,
            device=self.device,
            verbose=False,
        )
        t1 = time.perf_counter()

        r0 = preds[0]
        speed = r0.speed or {}
        detections: list[Detection] = []
        if r0.boxes is not None and len(r0.boxes) > 0:
            for xyxy, c, cls_id in zip(
                r0.boxes.xyxy.cpu().numpy(),
                r0.boxes.conf.cpu().numpy(),
                r0.boxes.cls.cpu().numpy(),
            ):
                cid = int(cls_id)
                cname = (
                    self.class_names[cid]
                    if 0 <= cid < len(self.class_names)
                    else str(cid)
                )
                detections.append(
                    Detection(
                        class_id=cid,
                        class_name=cname,
                        confidence=float(c),
                        bbox_xyxy=(
                            float(xyxy[0]),
                            float(xyxy[1]),
                            float(xyxy[2]),
                            float(xyxy[3]),
                        ),
                    )
                )

        return InferenceResult(
            detections=detections,
            preprocess_ms=float(speed.get("preprocess", 0.0)),
            inference_ms=float(speed.get("inference", 0.0)),
            postprocess_ms=float(speed.get("postprocess", 0.0)),
            total_ms=(t1 - t0) * 1000.0,
            image_shape=orig_shape,
        )
