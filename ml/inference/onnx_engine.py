"""Object-oriented ONNX Runtime + OpenCV inference engine for Construction-PPE."""

from __future__ import annotations

import time
from dataclasses import dataclass
from pathlib import Path
from typing import Optional, Sequence

import cv2
import numpy as np
import onnxruntime as ort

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


def letterbox(
    image: np.ndarray,
    new_shape: tuple[int, int] = (640, 640),
    color: tuple[int, int, int] = (114, 114, 114),
) -> tuple[np.ndarray, float, tuple[float, float]]:
    """Resize image with unchanged aspect ratio using padding (Ultralytics style).

    Returns:
        padded_image: Resized and padded BGR image of shape (new_h, new_w, 3).
        ratio: Uniform scale ratio applied to original width and height.
        pad: (dw, dh) half-padding offsets on left and top edges.
    """
    orig_h, orig_w = image.shape[:2]
    target_h, target_w = new_shape

    ratio = min(target_h / orig_h, target_w / orig_w)
    unpad_w = int(round(orig_w * ratio))
    unpad_h = int(round(orig_h * ratio))

    dw = (target_w - unpad_w) / 2.0
    dh = (target_h - unpad_h) / 2.0

    if (orig_w, orig_h) != (unpad_w, unpad_h):
        resized = cv2.resize(image, (unpad_w, unpad_h), interpolation=cv2.INTER_LINEAR)
    else:
        resized = image

    top = int(round(dh - 0.1))
    bottom = int(round(dh + 0.1))
    left = int(round(dw - 0.1))
    right = int(round(dw + 0.1))

    padded = cv2.copyMakeBorder(
        resized, top, bottom, left, right, cv2.BORDER_CONSTANT, value=color
    )
    return padded, ratio, (dw, dh)


def restore_boxes(
    boxes_xyxy: np.ndarray,
    ratio: float,
    pad: tuple[float, float],
    orig_shape: tuple[int, int],
) -> np.ndarray:
    """Map [x1, y1, x2, y2] boxes from letterboxed space back to original image pixels."""
    if boxes_xyxy.size == 0:
        return boxes_xyxy

    restored = boxes_xyxy.astype(np.float32).copy()
    dw, dh = pad
    orig_h, orig_w = orig_shape

    restored[:, [0, 2]] -= dw
    restored[:, [1, 3]] -= dh
    restored[:, :4] /= ratio

    restored[:, [0, 2]] = np.clip(restored[:, [0, 2]], 0.0, float(orig_w))
    restored[:, [1, 3]] = np.clip(restored[:, [1, 3]], 0.0, float(orig_h))
    return restored


class PPEInferenceEngine:
    """CPU-compatible ONNX Runtime inference engine for VisionGuard AI."""

    def __init__(
        self,
        model_path: str | Path,
        conf_threshold: float = 0.25,
        iou_threshold: float = 0.45,
        input_size: tuple[int, int] = (640, 640),
        class_names: Sequence[str] = DEFAULT_CLASS_NAMES,
        providers: Optional[Sequence[str]] = None,
    ) -> None:
        self.model_path = Path(model_path)
        if not self.model_path.exists():
            raise FileNotFoundError(f"ONNX model not found: {self.model_path}")

        self.conf_threshold = float(conf_threshold)
        self.iou_threshold = float(iou_threshold)
        self.input_size = (int(input_size[0]), int(input_size[1]))
        self.class_names = tuple(class_names)

        sess_opts = ort.SessionOptions()
        sess_opts.graph_optimization_level = ort.GraphOptimizationLevel.ORT_ENABLE_ALL
        active_providers = list(providers) if providers else ["CPUExecutionProvider"]
        self.session = ort.InferenceSession(
            str(self.model_path), sess_options=sess_opts, providers=active_providers
        )
        self.input_name = self.session.get_inputs()[0].name
        self.output_names = [out.name for out in self.session.get_outputs()]

    def preprocess(
        self, bgr_image: np.ndarray
    ) -> tuple[np.ndarray, float, tuple[float, float]]:
        """Letterbox, convert BGR->RGB, normalize to [0, 1], and transpose to NCHW."""
        padded, ratio, pad = letterbox(bgr_image, new_shape=self.input_size)
        rgb = cv2.cvtColor(padded, cv2.COLOR_BGR2RGB)
        chw = np.transpose(rgb, (2, 0, 1)).astype(np.float32) / 255.0
        nchw = np.ascontiguousarray(chw[np.newaxis, ...])
        return nchw, ratio, pad

    def postprocess(
        self,
        raw_output: np.ndarray,
        ratio: float,
        pad: tuple[float, float],
        orig_shape: tuple[int, int],
    ) -> list[Detection]:
        """Decode Ultralytics YOLO ONNX output, filter by confidence, apply NMS, restore coords."""
        # Expected shape: (1, 4 + num_classes, num_anchors) -> transpose to (num_anchors, 4 + C)
        preds = np.squeeze(raw_output, axis=0)
        if preds.ndim != 2:
            raise ValueError(f"Unexpected ONNX output shape: {raw_output.shape}")
        expected_dim = 4 + len(self.class_names)
        if preds.shape[0] == expected_dim and preds.shape[1] != expected_dim:
            preds = preds.T
        elif preds.shape[1] != expected_dim and preds.shape[0] < preds.shape[1]:
            preds = preds.T

        boxes_cxcywh = preds[:, :4]
        class_scores = preds[:, 4:]

        class_ids = np.argmax(class_scores, axis=1)
        confidences = class_scores[np.arange(len(class_scores)), class_ids]

        mask = confidences >= self.conf_threshold
        if not np.any(mask):
            return []

        boxes_cxcywh = boxes_cxcywh[mask]
        confidences = confidences[mask]
        class_ids = class_ids[mask]

        # Convert [cx, cy, w, h] -> [x1, y1, x2, y2] and [x1, y1, w, h] for cv2.dnn.NMSBoxes
        x1 = boxes_cxcywh[:, 0] - boxes_cxcywh[:, 2] / 2.0
        y1 = boxes_cxcywh[:, 1] - boxes_cxcywh[:, 3] / 2.0
        w = boxes_cxcywh[:, 2]
        h = boxes_cxcywh[:, 3]

        nms_boxes = np.stack([x1, y1, w, h], axis=1).tolist()
        indices = cv2.dnn.NMSBoxes(
            nms_boxes,
            confidences.tolist(),
            self.conf_threshold,
            self.iou_threshold,
        )
        if len(indices) == 0:
            return []

        keep = np.asarray(indices).reshape(-1)
        kept_xyxy = np.stack(
            [x1[keep], y1[keep], x1[keep] + w[keep], y1[keep] + h[keep]], axis=1
        )
        restored_xyxy = restore_boxes(kept_xyxy, ratio, pad, orig_shape)

        detections: list[Detection] = []
        for idx, box in zip(keep, restored_xyxy):
            cid = int(class_ids[idx])
            cname = (
                self.class_names[cid] if 0 <= cid < len(self.class_names) else str(cid)
            )
            detections.append(
                Detection(
                    class_id=cid,
                    class_name=cname,
                    confidence=float(confidences[idx]),
                    bbox_xyxy=(
                        float(box[0]),
                        float(box[1]),
                        float(box[2]),
                        float(box[3]),
                    ),
                )
            )
        return detections

    def infer_raw(self, input_tensor: np.ndarray) -> np.ndarray:
        """Run model-only ONNX Runtime inference on a preprocessed NCHW tensor."""
        outputs = self.session.run(self.output_names, {self.input_name: input_tensor})
        return outputs[0]

    def predict_image(self, image: str | Path | np.ndarray) -> InferenceResult:
        """Run full end-to-end inference on an image path or BGR numpy array."""
        t0 = time.perf_counter()
        if isinstance(image, (str, Path)):
            bgr = cv2.imread(str(image))
            if bgr is None:
                raise RuntimeError(f"Failed to load image: {image}")
        else:
            bgr = image

        orig_shape = (bgr.shape[0], bgr.shape[1])

        t_pre_start = time.perf_counter()
        tensor, ratio, pad = self.preprocess(bgr)
        t_pre_end = time.perf_counter()

        raw_out = self.infer_raw(tensor)
        t_inf_end = time.perf_counter()

        detections = self.postprocess(raw_out, ratio, pad, orig_shape)
        t_post_end = time.perf_counter()

        return InferenceResult(
            detections=detections,
            preprocess_ms=(t_pre_end - t_pre_start) * 1000.0,
            inference_ms=(t_inf_end - t_pre_end) * 1000.0,
            postprocess_ms=(t_post_end - t_inf_end) * 1000.0,
            total_ms=(t_post_end - t0) * 1000.0,
            image_shape=orig_shape,
        )

    def predict_video(
        self,
        video_path: str | Path,
        output_path: Optional[str | Path] = None,
        max_frames: Optional[int] = None,
    ) -> list[InferenceResult]:
        """Run frame-by-frame inference on a video file, optionally writing annotated output."""
        cap = cv2.VideoCapture(str(video_path))
        if not cap.isOpened():
            raise RuntimeError(f"Failed to open video: {video_path}")

        writer: Optional[cv2.VideoWriter] = None
        if output_path is not None:
            fps = cap.get(cv2.CAP_PROP_FPS) or 25.0
            width = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH))
            height = int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT))
            fourcc = cv2.VideoWriter_fourcc(*"mp4v")
            writer = cv2.VideoWriter(str(output_path), fourcc, fps, (width, height))

        results: list[InferenceResult] = []
        frame_idx = 0
        try:
            while True:
                if max_frames is not None and frame_idx >= max_frames:
                    break
                ok, frame = cap.read()
                if not ok:
                    break
                res = self.predict_image(frame)
                results.append(res)
                if writer is not None:
                    annotated = self.draw_detections(frame, res.detections)
                    writer.write(annotated)
                frame_idx += 1
        finally:
            cap.release()
            if writer is not None:
                writer.release()
        return results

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
