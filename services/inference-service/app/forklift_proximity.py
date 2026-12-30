"""Image-space worker-forklift proximity heuristic (no metric distance claims)."""

from __future__ import annotations

import math
import time
from dataclasses import dataclass
from datetime import datetime, timezone
from typing import Optional, Sequence
from uuid import uuid4

from ml.inference.base import Detection
from app.tracker import ByteTracker, TrackedObject


def normalized_proximity_ratio(
    box_a: tuple[float, float, float, float],
    box_b: tuple[float, float, float, float],
) -> float:
    """Compute center distance divided by combined half-diagonals in image pixel space.

    Note: This is strictly an uncalibrated 2D image-space heuristic and does NOT
    measure physical distance in meters.
    """
    acx, acy = (box_a[0] + box_a[2]) / 2.0, (box_a[1] + box_a[3]) / 2.0
    bcx, bcy = (box_b[0] + box_b[2]) / 2.0, (box_b[1] + box_b[3]) / 2.0
    dist = math.hypot(acx - bcx, acy - bcy)

    diag_a = math.hypot(max(1.0, box_a[2] - box_a[0]), max(1.0, box_a[3] - box_a[1]))
    diag_b = math.hypot(max(1.0, box_b[2] - box_b[0]), max(1.0, box_b[3] - box_b[1]))
    scale = max(1.0, 0.5 * (diag_a + diag_b))
    return dist / scale


@dataclass
class ProximityAlert:
    event_id: str
    camera_id: str
    person_track_id: int
    forklift_track_id: int
    proximity_ratio: float
    person_bbox: tuple[float, float, float, float]
    forklift_bbox: tuple[float, float, float, float]
    timestamp: str


class ForkliftProximityMonitor:
    """Monitors Person-forklift image-space proximity with temporal confirm & cooldown."""

    def __init__(
        self,
        threshold_ratio: float = 1.15,
        confirm_frames: int = 2,
        cooldown_seconds: float = 30.0,
    ) -> None:
        self.threshold_ratio = float(threshold_ratio)
        self.confirm_frames = max(1, int(confirm_frames))
        self.cooldown_seconds = float(cooldown_seconds)
        self._forklift_trackers: dict[str, ByteTracker] = {}
        self._hits: dict[tuple[str, int, int], int] = {}
        self._cooldowns: dict[tuple[str, int, int], float] = {}

    def evaluate(
        self,
        camera_id: str,
        person_tracks: Sequence[TrackedObject],
        all_detections: Sequence[Detection],
        now_monotonic: Optional[float] = None,
    ) -> list[ProximityAlert]:
        now = time.monotonic() if now_monotonic is None else float(now_monotonic)
        ts_iso = datetime.now(timezone.utc).isoformat()

        forklift_dets = [d for d in all_detections if d.class_name == "forklift"]
        fl_tracker = self._forklift_trackers.setdefault(camera_id, ByteTracker())
        fl_tracks = fl_tracker.update(forklift_dets)

        alerts: list[ProximityAlert] = []
        active_pairs: set[tuple[str, int, int]] = set()

        for pt in person_tracks:
            for ft in fl_tracks:
                ratio = normalized_proximity_ratio(pt.bbox_xyxy, ft.bbox_xyxy)
                key = (camera_id, pt.track_id, ft.track_id)
                if ratio <= self.threshold_ratio:
                    active_pairs.add(key)
                    hits = self._hits.get(key, 0) + 1
                    self._hits[key] = hits
                    last_emitted = self._cooldowns.get(key, 0.0)
                    in_cooldown = last_emitted > 0.0 and (now - last_emitted) < self.cooldown_seconds
                    if hits >= self.confirm_frames and not in_cooldown:
                        self._cooldowns[key] = now
                        alerts.append(
                            ProximityAlert(
                                event_id=str(uuid4()),
                                camera_id=camera_id,
                                person_track_id=pt.track_id,
                                forklift_track_id=ft.track_id,
                                proximity_ratio=round(ratio, 3),
                                person_bbox=pt.bbox_xyxy,
                                forklift_bbox=ft.bbox_xyxy,
                                timestamp=ts_iso,
                            )
                        )

        for key in list(self._hits.keys()):
            if key[0] == camera_id and key not in active_pairs:
                del self._hits[key]

        return alerts
