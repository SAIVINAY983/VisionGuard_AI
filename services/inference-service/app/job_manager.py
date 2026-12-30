"""Bounded asynchronous video job queue with backpressure and temp file cleanup."""

from __future__ import annotations

import asyncio
import logging
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass, field
from datetime import datetime, timezone
from pathlib import Path
from typing import Optional
from uuid import uuid4

import cv2
import numpy as np

from ml.inference.base import BasePPEInferenceEngine
from app.config import Settings
from app.kafka_producer import VisionGuardKafkaProducer
from app.schemas import (
    BoundingBox,
    DetectionDTO,
    DetectionEventV1,
    JobStatusResponse,
    SystemEventV1,
    ViolationEventV1,
)
from app.violation_detector import ViolationDetector

logger = logging.getLogger("visionguard.jobs")


def _utc_now() -> str:
    return datetime.now(timezone.utc).isoformat()


def _to_detection_dtos(detections) -> list[DetectionDTO]:
    return [
        DetectionDTO(
            class_id=d.class_id,
            class_name=d.class_name,
            confidence=round(d.confidence, 4),
            bbox=BoundingBox(
                x1=round(d.bbox_xyxy[0], 2),
                y1=round(d.bbox_xyxy[1], 2),
                x2=round(d.bbox_xyxy[2], 2),
                y2=round(d.bbox_xyxy[3], 2),
            ),
        )
        for d in detections
    ]


@dataclass
class VideoJobRecord:
    job_id: str
    source_id: str
    video_path: Path
    frame_stride: int
    conf_threshold: float
    iou_threshold: float
    status: str = "QUEUED"
    frames_processed: int = 0
    detections_total: int = 0
    violations_total: int = 0
    mean_inference_ms: float = 0.0
    error: Optional[str] = None
    created_at: str = field(default_factory=_utc_now)
    updated_at: str = field(default_factory=_utc_now)

    def to_response(self) -> JobStatusResponse:
        return JobStatusResponse(
            job_id=self.job_id,
            source_id=self.source_id,
            status=self.status,  # type: ignore[arg-type]
            frames_processed=self.frames_processed,
            detections_total=self.detections_total,
            violations_total=self.violations_total,
            mean_inference_ms=round(self.mean_inference_ms, 3),
            error=self.error,
            created_at=self.created_at,
            updated_at=self.updated_at,
        )


class InferenceMetricsTracker:
    """Tracks cumulative inference counts and latencies."""

    def __init__(self) -> None:
        self.images_processed: int = 0
        self.video_frames_processed: int = 0
        self.total_detections: int = 0
        self.total_violations: int = 0
        self._latencies_ms: list[float] = []

    def record(self, total_ms: float, det_count: int, viol_count: int, is_video: bool = False) -> None:
        if is_video:
            self.video_frames_processed += 1
        else:
            self.images_processed += 1
        self.total_detections += det_count
        self.total_violations += viol_count
        self._latencies_ms.append(total_ms)
        if len(self._latencies_ms) > 500:
            self._latencies_ms = self._latencies_ms[-500:]

    def snapshot(self, queue_depth: int, max_queue_size: int) -> dict[str, object]:
        if self._latencies_ms:
            arr = np.asarray(self._latencies_ms, dtype=np.float64)
            mean_ms = float(np.mean(arr))
            p95_ms = float(np.percentile(arr, 95))
            fps = round(1000.0 / mean_ms, 2) if mean_ms > 0 else 0.0
        else:
            mean_ms = 0.0
            p95_ms = 0.0
            fps = 0.0
        return {
            "images_processed": self.images_processed,
            "video_frames_processed": self.video_frames_processed,
            "total_detections": self.total_detections,
            "total_violations": self.total_violations,
            "mean_latency_ms": round(mean_ms, 3),
            "p95_latency_ms": round(p95_ms, 3),
            "estimated_fps": fps,
            "queue_depth": queue_depth,
            "max_queue_size": max_queue_size,
        }


class VideoJobManager:
    """Manages bounded async video processing queue without blocking the event loop."""

    def __init__(
        self,
        engine: BasePPEInferenceEngine,
        violation_detector: ViolationDetector,
        kafka_producer: VisionGuardKafkaProducer,
        settings: Settings,
        metrics: InferenceMetricsTracker,
    ) -> None:
        self.engine = engine
        self.violation_detector = violation_detector
        self.kafka_producer = kafka_producer
        self.settings = settings
        self.metrics = metrics
        self.queue: asyncio.Queue[str] = asyncio.Queue(maxsize=settings.max_queue_size)
        self.jobs: dict[str, VideoJobRecord] = {}
        self._executor = ThreadPoolExecutor(
            max_workers=settings.worker_threads, thread_name_prefix="vg-video"
        )
        self._worker_task: Optional[asyncio.Task[None]] = None

    async def start(self) -> None:
        if self._worker_task is None:
            self._worker_task = asyncio.create_task(self._worker_loop())

    async def stop(self) -> None:
        if self._worker_task is not None:
            self._worker_task.cancel()
            try:
                await self._worker_task
            except asyncio.CancelledError:
                pass
            self._worker_task = None
        self._executor.shutdown(wait=False)

    def submit_job(
        self,
        source_id: str,
        video_path: Path,
        frame_stride: int,
        conf_threshold: float,
        iou_threshold: float,
    ) -> VideoJobRecord:
        if self.queue.full():
            raise asyncio.QueueFull("Video processing queue is full")
        job_id = str(uuid4())
        rec = VideoJobRecord(
            job_id=job_id,
            source_id=source_id,
            video_path=video_path,
            frame_stride=frame_stride,
            conf_threshold=conf_threshold,
            iou_threshold=iou_threshold,
        )
        self.jobs[job_id] = rec
        self.queue.put_nowait(job_id)
        return rec

    async def _worker_loop(self) -> None:
        loop = asyncio.get_running_loop()
        while True:
            job_id = await self.queue.get()
            rec = self.jobs.get(job_id)
            if rec is None:
                self.queue.task_done()
                continue
            try:
                rec.status = "PROCESSING"
                rec.updated_at = _utc_now()
                await loop.run_in_executor(self._executor, self._process_video_sync, rec)
                rec.status = "COMPLETED"
                rec.updated_at = _utc_now()
                self.kafka_producer.publish(
                    self.settings.kafka_topic_system_events,
                    rec.job_id,
                    SystemEventV1(
                        event_type="video.job.completed",
                        service=self.settings.service_name,
                        status="COMPLETED",
                        details={
                            "job_id": rec.job_id,
                            "source_id": rec.source_id,
                            "frames_processed": rec.frames_processed,
                            "violations_total": rec.violations_total,
                        },
                    ),
                )
            except Exception as exc:
                logger.exception("Video job %s failed: %s", job_id, exc)
                rec.status = "FAILED"
                rec.error = str(exc)
                rec.updated_at = _utc_now()
            finally:
                rec.video_path.unlink(missing_ok=True)
                self.queue.task_done()

    def _process_video_sync(self, rec: VideoJobRecord) -> None:
        cap = cv2.VideoCapture(str(rec.video_path))
        if not cap.isOpened():
            raise RuntimeError(f"Could not open video file: {rec.video_path}")

        inf_times: list[float] = []
        raw_idx = 0
        try:
            while True:
                ok, frame = cap.read()
                if not ok:
                    break
                if raw_idx % max(1, rec.frame_stride) == 0:
                    res = self.engine.predict_image(
                        frame,
                        conf_threshold=rec.conf_threshold,
                        iou_threshold=rec.iou_threshold,
                    )
                    inf_times.append(res.inference_ms)
                    rec.frames_processed += 1
                    rec.detections_total += len(res.detections)

                    det_dtos = _to_detection_dtos(res.detections)
                    self.kafka_producer.publish(
                        self.settings.kafka_topic_detections,
                        rec.source_id,
                        DetectionEventV1(
                            source_id=rec.source_id,
                            job_id=rec.job_id,
                            frame_index=raw_idx,
                            backend=self.engine.backend_name,
                            inference_ms=round(res.inference_ms, 3),
                            total_ms=round(res.total_ms, 3),
                            detection_count=len(det_dtos),
                            detections=det_dtos,
                        ),
                    )

                    alerts = self.violation_detector.evaluate_frame(
                        source_id=rec.source_id,
                        detections=res.detections,
                        frame_index=raw_idx,
                        job_id=rec.job_id,
                        frame_bgr=frame,
                        is_single_image=False,
                    )
                    rec.violations_total += len(alerts)
                    for alert in alerts:
                        self.kafka_producer.publish(
                            self.settings.kafka_topic_violations,
                            alert.source_id,
                            ViolationEventV1(
                                event_id=alert.event_id,
                                timestamp=alert.timestamp,
                                source_id=alert.source_id,
                                job_id=alert.job_id,
                                violation_class=alert.violation_class,
                                confidence=round(alert.confidence, 4),
                                bbox=BoundingBox(
                                    x1=round(alert.bbox_xyxy[0], 2),
                                    y1=round(alert.bbox_xyxy[1], 2),
                                    x2=round(alert.bbox_xyxy[2], 2),
                                    y2=round(alert.bbox_xyxy[3], 2),
                                ),
                                frame_index=alert.frame_index,
                                evidence_image_path=alert.evidence_image_path,
                            ),
                        )

                    self.metrics.record(
                        res.total_ms, len(res.detections), len(alerts), is_video=True
                    )
                    rec.updated_at = _utc_now()
                raw_idx += 1
        finally:
            cap.release()

        rec.mean_inference_ms = float(np.mean(inf_times)) if inf_times else 0.0
