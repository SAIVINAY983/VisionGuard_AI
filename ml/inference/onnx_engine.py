"""Object-oriented ONNX Runtime + OpenCV inference engine for Construction-PPE."""

from __future__ import annotations

import time
from pathlib import Path
from typing import Optional, Sequence

import cv2
import numpy as np
import onnxruntime as ort

from ml.inference.base import (
    DEFAULT_CLASS_NAMES,
    BasePPEInferenceEngine,
    Detection,
    InferenceResult,
)


def letterbox(
    image: np.ndarray,
    new_shape: tuple[int, int] = (640, 640),
    color: tuple[int, int, int] = (114, 114, 114),
) -> tuple[np.ndarray, float, tuple[float, float]]:
    """Resize image with unchanged aspect ratio using padding (Ultralytics style)."""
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


class PPEInferenceEngine(BasePPEInferenceEngine):
    """CPU-optimized ONNX Runtime inference engine for VisionGuard AI."""

    backend_name = "onnx"

    def __init__(
        self,
        model_path: str | Path,
        conf_threshold: float = 0.25,
        iou_threshold: float = 0.45,
        input_size: tuple[int, int] = (640, 640),
        class_names: Sequence[str] = DEFAULT_CLASS_NAMES,
        providers: Optional[Sequence[str]] = None,
        intra_op_num_threads: int = 6,
        inter_op_num_threads: int = 1,
        execution_mode: str = "sequential",
    ) -> None:
        super().__init__(
            model_path=model_path,
            conf_threshold=conf_threshold,
            iou_threshold=iou_threshold,
            input_size=input_size,
            class_names=class_names,
        )
        self.intra_op_num_threads = int(intra_op_num_threads)
        self.inter_op_num_threads = int(inter_op_num_threads)
        self.execution_mode = execution_mode

        sess_opts = ort.SessionOptions()
        sess_opts.graph_optimization_level = ort.GraphOptimizationLevel.ORT_ENABLE_ALL
        sess_opts.intra_op_num_threads = self.intra_op_num_threads
        sess_opts.inter_op_num_threads = self.inter_op_num_threads
        sess_opts.execution_mode = (
            ort.ExecutionMode.ORT_PARALLEL
            if execution_mode == "parallel"
            else ort.ExecutionMode.ORT_SEQUENTIAL
        )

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
        conf_threshold: Optional[float] = None,
        iou_threshold: Optional[float] = None,
    ) -> list[Detection]:
        """Decode Ultralytics YOLO ONNX output, filter by confidence, apply NMS, restore coords."""
        conf_thr = self.conf_threshold if conf_threshold is None else float(conf_threshold)
        iou_thr = self.iou_threshold if iou_threshold is None else float(iou_threshold)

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

        mask = confidences >= conf_thr
        if not np.any(mask):
            return []

        boxes_cxcywh = boxes_cxcywh[mask]
        confidences = confidences[mask]
        class_ids = class_ids[mask]

        x1 = boxes_cxcywh[:, 0] - boxes_cxcywh[:, 2] / 2.0
        y1 = boxes_cxcywh[:, 1] - boxes_cxcywh[:, 3] / 2.0
        w = boxes_cxcywh[:, 2]
        h = boxes_cxcywh[:, 3]

        nms_boxes = np.stack([x1, y1, w, h], axis=1).tolist()
        indices = cv2.dnn.NMSBoxes(
            nms_boxes,
            confidences.tolist(),
            conf_thr,
            iou_thr,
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

    def predict_image(
        self,
        image: str | Path | np.ndarray,
        conf_threshold: Optional[float] = None,
        iou_threshold: Optional[float] = None,
    ) -> InferenceResult:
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

        detections = self.postprocess(
            raw_out,
            ratio,
            pad,
            orig_shape,
            conf_threshold=conf_threshold,
            iou_threshold=iou_threshold,
        )
        t_post_end = time.perf_counter()

        return InferenceResult(
            detections=detections,
            preprocess_ms=(t_pre_end - t_pre_start) * 1000.0,
            inference_ms=(t_inf_end - t_pre_end) * 1000.0,
            postprocess_ms=(t_post_end - t_inf_end) * 1000.0,
            total_ms=(t_post_end - t0) * 1000.0,
            image_shape=orig_shape,
        )
