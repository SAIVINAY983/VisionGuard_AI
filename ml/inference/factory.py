"""Factory for selecting PyTorch or ONNX Runtime inference engine via configuration."""

from __future__ import annotations

import os
from pathlib import Path
from typing import Optional

from ml.inference.base import BasePPEInferenceEngine
from ml.inference.onnx_engine import PPEInferenceEngine
from ml.inference.pytorch_engine import PyTorchInferenceEngine


def create_inference_engine(
    backend: Optional[str] = None,
    model_path: Optional[str | Path] = None,
    conf_threshold: Optional[float] = None,
    iou_threshold: Optional[float] = None,
    intra_op_num_threads: Optional[int] = None,
    inter_op_num_threads: Optional[int] = None,
) -> BasePPEInferenceEngine:
    """Instantiate the configured inference engine ('onnx' or 'pytorch')."""
    selected = (backend or os.environ.get("INFERENCE_BACKEND", "onnx")).strip().lower()
    conf = (
        conf_threshold
        if conf_threshold is not None
        else float(os.environ.get("CONFIDENCE_THRESHOLD", "0.25"))
    )
    iou = (
        iou_threshold
        if iou_threshold is not None
        else float(os.environ.get("IOU_THRESHOLD", "0.45"))
    )

    if selected == "onnx":
        resolved_path = Path(
            model_path or os.environ.get("ONNX_MODEL_PATH", "ml/models/best.onnx")
        )
        intra = (
            intra_op_num_threads
            if intra_op_num_threads is not None
            else int(os.environ.get("ONNX_INTRA_OP_THREADS", "6"))
        )
        inter = (
            inter_op_num_threads
            if inter_op_num_threads is not None
            else int(os.environ.get("ONNX_INTER_OP_THREADS", "1"))
        )
        return PPEInferenceEngine(
            model_path=resolved_path,
            conf_threshold=conf,
            iou_threshold=iou,
            intra_op_num_threads=intra,
            inter_op_num_threads=inter,
        )

    if selected == "pytorch":
        resolved_path = Path(
            model_path or os.environ.get("PT_MODEL_PATH", "ml/models/best.pt")
        )
        return PyTorchInferenceEngine(
            model_path=resolved_path,
            conf_threshold=conf,
            iou_threshold=iou,
        )

    raise ValueError(
        f"Unsupported INFERENCE_BACKEND '{selected}'. Expected 'onnx' or 'pytorch'."
    )
