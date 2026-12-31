"""Dedicated PPE safety violation detection with temporal confirmation & deduplication."""

from __future__ import annotations

import time
from dataclasses import dataclass, field
from pathlib import Path
from typing import Optional, Sequence
from uuid import uuid4

import cv2
import numpy as np

from ml.inference.base import BasePPEInferenceEngine, Detection


PRIMARY_VIOLATION_CLASSES: frozenset[str] = frozenset({"no_helmet", "no_vest"})


def compute_iou_xyxy(
    a: tuple[float, float, float, float], b: tuple[float, float, float, float]
) -> float:
    """Compute IoU between two [x1, y1, x2, y2] boxes."""
    x1 = max(a[0], b[0])
    y1 = max(a[1], b[1])
    x2 = min(a[2], b[2])
    y2 = min(a[3], b[3])
    inter = max(0.0, x2 - x1) * max(0.0, y2 - y1)
    area_a = max(0.0, a[2] - a[0]) * max(0.0, a[3] - a[1])
    area_b = max(0.0, b[2] - b[0]) * max(0.0, b[3] - b[1])
    union = area_a + area_b - inter
    return inter / union if union > 0 else 0.0


@dataclass
class _TrackState:
    violation_class: str
    last_bbox: tuple[float, float, float, float]
    track_id: Optional[int] = None
    consecutive_hits: int = 1
    last_seen_frame: int = 0
    last_emitted_ts: float = 0.0


@dataclass
class ViolationAlert:
    event_id: str
    source_id: str
    job_id: Optional[str]
    violation_class: str
    confidence: float
    bbox_xyxy: tuple[float, float, float, float]
    frame_index: int
    evidence_image_path: Optional[str]
    timestamp: str
    track_id: Optional[int] = None


class ViolationDetector:
    """Evaluates detections for PPE violations with temporal confirmation and cooldown deduplication.

    Note: Never infers worker-level compliance from raw bounding-box counts
    (e.g., comparing Person count vs helmet count), because occlusion and
    distant workers make raw counts unreliable. Alerts are triggered strictly
    from explicit violation class detections (`no_helmet`, `no_vest`).
    """

    def __init__(
        self,
        primary_classes: frozenset[str] = PRIMARY_VIOLATION_CLASSES,
        confidence_threshold: float = 0.35,
        temporal_confirm_frames: int = 2,
        cooldown_seconds: float = 30.0,
        dedup_iou_threshold: float = 0.35,
        evidence_dir: Optional[str | Path] = None,
        storage: Optional[object] = None,
    ) -> None:
        self.primary_classes = primary_classes
        self.confidence_threshold = float(confidence_threshold)
        self.temporal_confirm_frames = max(1, int(temporal_confirm_frames))
        self.cooldown_seconds = float(cooldown_seconds)
        self.dedup_iou_threshold = float(dedup_iou_threshold)
        self.evidence_dir = Path(evidence_dir) if evidence_dir else None
        self.storage = storage
        if self.evidence_dir:
            self.evidence_dir.mkdir(parents=True, exist_ok=True)
        self._tracks_by_source: dict[str, list[_TrackState]] = {}

    def evaluate_frame(
        self,
        source_id: str,
        detections: Sequence[Detection],
        frame_index: int = 0,
        job_id: Optional[str] = None,
        frame_bgr: Optional[np.ndarray] = None,
        timestamp_iso: Optional[str] = None,
        now_monotonic: Optional[float] = None,
        is_single_image: bool = False,
        track_ids: Optional[Sequence[Optional[int]]] = None,
    ) -> list[ViolationAlert]:
        """Filter detections for primary violations, apply temporal confirmation and cooldown."""
        from datetime import datetime, timezone

        now = time.monotonic() if now_monotonic is None else float(now_monotonic)
        ts_iso = timestamp_iso or datetime.now(timezone.utc).isoformat()
        required_hits = 1 if is_single_image else self.temporal_confirm_frames

        candidates = [
            (d, track_ids[idx] if track_ids and idx < len(track_ids) else None)
            for idx, d in enumerate(detections)
            if d.class_name in self.primary_classes
            and d.confidence >= self.confidence_threshold
        ]

        tracks = self._tracks_by_source.setdefault(source_id, [])
        if not is_single_image:
            tracks[:] = [
                t
                for t in tracks
                if (frame_index - t.last_seen_frame) <= 3
                or (now - t.last_emitted_ts) < self.cooldown_seconds
            ]

        alerts: list[ViolationAlert] = []
        for det, tid in candidates:
            if is_single_image:
                event_id = str(uuid4())
                ev_path = self._save_evidence(event_id, frame_bgr, detections)
                alerts.append(
                    ViolationAlert(
                        event_id=event_id,
                        source_id=source_id,
                        job_id=job_id,
                        violation_class=det.class_name,
                        confidence=det.confidence,
                        bbox_xyxy=det.bbox_xyxy,
                        frame_index=frame_index,
                        evidence_image_path=ev_path,
                        timestamp=ts_iso,
                        track_id=tid,
                    )
                )
                continue

            matched = self._find_matching_track(tracks, det.class_name, det.bbox_xyxy, tid)
            if matched is None:
                matched = _TrackState(
                    violation_class=det.class_name,
                    last_bbox=det.bbox_xyxy,
                    track_id=tid,
                    consecutive_hits=1,
                    last_seen_frame=frame_index,
                    last_emitted_ts=0.0,
                )
                tracks.append(matched)
            else:
                if frame_index - matched.last_seen_frame <= 2:
                    matched.consecutive_hits += 1
                else:
                    matched.consecutive_hits = 1
                matched.last_bbox = det.bbox_xyxy
                matched.last_seen_frame = frame_index
                if tid is not None:
                    matched.track_id = tid

            in_cooldown = (
                matched.last_emitted_ts > 0.0
                and (now - matched.last_emitted_ts) < self.cooldown_seconds
            )
            if matched.consecutive_hits >= required_hits and not in_cooldown:
                matched.last_emitted_ts = now
                event_id = str(uuid4())
                ev_path = self._save_evidence(event_id, frame_bgr, detections)
                alerts.append(
                    ViolationAlert(
                        event_id=event_id,
                        source_id=source_id,
                        job_id=job_id,
                        violation_class=det.class_name,
                        confidence=det.confidence,
                        bbox_xyxy=det.bbox_xyxy,
                        frame_index=frame_index,
                        evidence_image_path=ev_path,
                        timestamp=ts_iso,
                        track_id=matched.track_id,
                    )
                )

        return alerts

    def _find_matching_track(
        self,
        tracks: list[_TrackState],
        violation_class: str,
        bbox_xyxy: tuple[float, float, float, float],
        track_id: Optional[int] = None,
    ) -> Optional[_TrackState]:
        if track_id is not None:
            for tr in tracks:
                if tr.violation_class == violation_class and tr.track_id == track_id:
                    return tr
        best_track: Optional[_TrackState] = None
        best_iou = 0.0
        for tr in tracks:
            if tr.violation_class != violation_class:
                continue
            iou = compute_iou_xyxy(tr.last_bbox, bbox_xyxy)
            if iou >= self.dedup_iou_threshold and iou >= best_iou:
                best_iou = iou
                best_track = tr
        return best_track

    def _save_evidence(
        self,
        event_id: str,
        frame_bgr: Optional[np.ndarray],
        detections: Sequence[Detection],
    ) -> Optional[str]:
        if frame_bgr is None or (self.evidence_dir is None and self.storage is None):
            return None
        annotated = BasePPEInferenceEngine.draw_detections(frame_bgr, detections)
        filename = f"{event_id}.jpg"
        if self.storage is not None and getattr(self.storage, "backend_name", "local") != "local":
            ok, buf = cv2.imencode(".jpg", annotated)
            if ok:
                try:
                    self.storage.upload_bytes(f"snapshots/{filename}", buf.tobytes(), "image/jpeg")  # type: ignore[attr-defined]
                    return f"snapshots/{filename}"
                except Exception:
                    pass
        if self.evidence_dir is None:
            return None
        out_path = self.evidence_dir / filename
        cv2.imwrite(str(out_path), annotated)
        return str(out_path)
