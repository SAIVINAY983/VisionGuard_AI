"""Versioned Pydantic schemas for REST API and Kafka events."""

from __future__ import annotations

from datetime import datetime, timezone
from typing import Literal, Optional
from uuid import uuid4

from pydantic import BaseModel, Field


def utc_now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


class BoundingBox(BaseModel):
    x1: float
    y1: float
    x2: float
    y2: float


class DetectionDTO(BaseModel):
    class_id: int
    class_name: str
    confidence: float
    bbox: BoundingBox
    track_id: Optional[int] = None


class ViolationRecordDTO(BaseModel):
    event_id: str = Field(default_factory=lambda: str(uuid4()))
    source_id: str
    job_id: Optional[str] = None
    violation_class: str
    confidence: float
    bbox: BoundingBox
    frame_index: int = 0
    track_id: Optional[int] = None
    evidence_image_path: Optional[str] = None
    timestamp: str = Field(default_factory=utc_now_iso)


# --- Versioned Kafka Event Schemas (v1) ---

class DetectionEventV1(BaseModel):
    schema_version: Literal["1.0"] = "1.0"
    event_id: str = Field(default_factory=lambda: str(uuid4()))
    event_type: Literal["detection.completed"] = "detection.completed"
    timestamp: str = Field(default_factory=utc_now_iso)
    source_id: str
    job_id: Optional[str] = None
    frame_index: int = 0
    backend: str
    inference_ms: float
    total_ms: float
    detection_count: int
    detections: list[DetectionDTO]


class ViolationEventV1(BaseModel):
    schema_version: Literal["1.0"] = "1.0"
    event_id: str
    event_type: Literal["violation.detected"] = "violation.detected"
    timestamp: str
    source_id: str
    job_id: Optional[str] = None
    violation_class: str
    confidence: float
    bbox: BoundingBox
    frame_index: int
    track_id: Optional[int] = None
    zone_id: Optional[str] = None
    severity: Literal["LOW", "MEDIUM", "HIGH", "CRITICAL"] = "HIGH"
    evidence_image_path: Optional[str] = None
    clip_path: Optional[str] = None


class SystemEventV1(BaseModel):
    schema_version: Literal["1.0"] = "1.0"
    event_id: str = Field(default_factory=lambda: str(uuid4()))
    event_type: str
    timestamp: str = Field(default_factory=utc_now_iso)
    service: str
    status: str
    details: dict[str, object] = Field(default_factory=dict)


# --- FastAPI Response Models ---

class ImagePredictionResponse(BaseModel):
    job_id: str
    source_id: str
    backend: str
    image_shape: tuple[int, int]
    preprocess_ms: float
    inference_ms: float
    postprocess_ms: float
    total_ms: float
    detections: list[DetectionDTO]
    violations_triggered: list[ViolationRecordDTO]
    annotated_image_base64: Optional[str] = None


class VideoJobAcceptedResponse(BaseModel):
    job_id: str
    source_id: str
    status: Literal["QUEUED"] = "QUEUED"
    frame_stride: int
    queue_depth: int


class JobStatusResponse(BaseModel):
    job_id: str
    source_id: str
    status: Literal["QUEUED", "PROCESSING", "COMPLETED", "FAILED"]
    frames_processed: int = 0
    detections_total: int = 0
    violations_total: int = 0
    mean_inference_ms: float = 0.0
    error: Optional[str] = None
    created_at: str
    updated_at: str
