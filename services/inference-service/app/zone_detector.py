"""Restricted polygon zone detection using worker ground-contact anchor points."""

from __future__ import annotations

import time
from dataclasses import dataclass
from datetime import datetime, timezone
from pathlib import Path
from typing import Optional, Sequence
from uuid import uuid4

import cv2
import numpy as np

from app.tracker import TrackedObject


def point_in_polygon(
    point: tuple[float, float], polygon: Sequence[tuple[float, float]]
) -> bool:
    """Ray-casting point-in-polygon test in normalized [0, 1] coordinates."""
    if len(polygon) < 3:
        return False
    px, py = point
    inside = False
    n = len(polygon)
    j = n - 1
    for i in range(n):
        xi, yi = polygon[i]
        xj, yj = polygon[j]
        intersect = ((yi > py) != (yj > py)) and (
            px < (xj - xi) * (py - yi) / ((yj - yi) if (yj - yi) != 0 else 1e-12) + xi
        )
        if intersect:
            inside = not inside
        j = i
    return inside


def worker_foot_anchor(
    bbox_xyxy: tuple[float, float, float, float], image_shape: tuple[int, int]
) -> tuple[float, float]:
    """Compute normalized bottom-center anchor point ((x1+x2)/2W, y2/H) of a Person bbox."""
    h, w = max(1, image_shape[0]), max(1, image_shape[1])
    x1, _, x2, y2 = bbox_xyxy
    return ((x1 + x2) / (2.0 * w), y2 / float(h))


@dataclass
class RestrictedZoneConfig:
    zone_id: str
    camera_id: str
    name: str
    polygon: list[tuple[float, float]]
    enabled: bool = True
    cooldown_seconds: float = 30.0
    confirm_frames: int = 2


@dataclass
class _ZoneOccupancyState:
    consecutive_hits: int = 0
    inside_confirmed: bool = False
    entered_at: float = 0.0
    last_alert_ts: float = 0.0


@dataclass
class ZoneEvent:
    event_id: str
    event_type: str  # zone.entered | zone.occupied | zone.exited
    camera_id: str
    zone_id: str
    zone_name: str
    track_id: int
    duration_sec: float
    timestamp: str
    evidence_image_path: Optional[str] = None


class RestrictedZoneDetector:
    """Tracks worker entry, persistent occupancy, and exit events for polygon zones."""

    def __init__(self, evidence_dir: Optional[str | Path] = None) -> None:
        self.zones_by_camera: dict[str, list[RestrictedZoneConfig]] = {}
        self._occupancy: dict[tuple[str, str, int], _ZoneOccupancyState] = {}
        self.evidence_dir = Path(evidence_dir) if evidence_dir else None
        if self.evidence_dir:
            self.evidence_dir.mkdir(parents=True, exist_ok=True)

    def set_zones(self, camera_id: str, zones: list[RestrictedZoneConfig]) -> None:
        self.zones_by_camera[camera_id] = [z for z in zones if z.enabled]

    def evaluate(
        self,
        camera_id: str,
        tracks: Sequence[TrackedObject],
        image_shape: tuple[int, int],
        frame_bgr: Optional[np.ndarray] = None,
        now_monotonic: Optional[float] = None,
    ) -> list[ZoneEvent]:
        zones = self.zones_by_camera.get(camera_id, [])
        if not zones:
            return []

        now = time.monotonic() if now_monotonic is None else float(now_monotonic)
        ts_iso = datetime.now(timezone.utc).isoformat()
        events: list[ZoneEvent] = []
        active_track_ids = {t.track_id for t in tracks}

        for zone in zones:
            for tr in tracks:
                key = (camera_id, zone.zone_id, tr.track_id)
                st = self._occupancy.setdefault(key, _ZoneOccupancyState())
                anchor = worker_foot_anchor(tr.bbox_xyxy, image_shape)
                inside = point_in_polygon(anchor, zone.polygon)

                if inside:
                    st.consecutive_hits += 1
                    if not st.inside_confirmed and st.consecutive_hits >= zone.confirm_frames:
                        st.inside_confirmed = True
                        st.entered_at = now
                        st.last_alert_ts = now
                        eid = str(uuid4())
                        ev_path = self._save_zone_evidence(eid, frame_bgr, zone, tr)
                        events.append(
                            ZoneEvent(
                                event_id=eid,
                                event_type="zone.entered",
                                camera_id=camera_id,
                                zone_id=zone.zone_id,
                                zone_name=zone.name,
                                track_id=tr.track_id,
                                duration_sec=0.0,
                                timestamp=ts_iso,
                                evidence_image_path=ev_path,
                            )
                        )
                    elif st.inside_confirmed and (now - st.last_alert_ts) >= zone.cooldown_seconds:
                        st.last_alert_ts = now
                        eid = str(uuid4())
                        ev_path = self._save_zone_evidence(eid, frame_bgr, zone, tr)
                        events.append(
                            ZoneEvent(
                                event_id=eid,
                                event_type="zone.occupied",
                                camera_id=camera_id,
                                zone_id=zone.zone_id,
                                zone_name=zone.name,
                                track_id=tr.track_id,
                                duration_sec=round(now - st.entered_at, 2),
                                timestamp=ts_iso,
                                evidence_image_path=ev_path,
                            )
                        )
                else:
                    if st.inside_confirmed:
                        events.append(
                            ZoneEvent(
                                event_id=str(uuid4()),
                                event_type="zone.exited",
                                camera_id=camera_id,
                                zone_id=zone.zone_id,
                                zone_name=zone.name,
                                track_id=tr.track_id,
                                duration_sec=round(now - st.entered_at, 2),
                                timestamp=ts_iso,
                            )
                        )
                    st.consecutive_hits = 0
                    st.inside_confirmed = False

        # Clean up exited/expired tracks
        for key in list(self._occupancy.keys()):
            if key[0] == camera_id and key[2] not in active_track_ids:
                st = self._occupancy.pop(key)
                if st.inside_confirmed:
                    events.append(
                        ZoneEvent(
                            event_id=str(uuid4()),
                            event_type="zone.exited",
                            camera_id=camera_id,
                            zone_id=key[1],
                            zone_name=key[1],
                            track_id=key[2],
                            duration_sec=round(now - st.entered_at, 2),
                            timestamp=ts_iso,
                        )
                    )
        return events

    def _save_zone_evidence(
        self,
        event_id: str,
        frame_bgr: Optional[np.ndarray],
        zone: RestrictedZoneConfig,
        track: TrackedObject,
    ) -> Optional[str]:
        if self.evidence_dir is None or frame_bgr is None:
            return None
        canvas = frame_bgr.copy()
        h, w = canvas.shape[:2]
        pts = np.array([[int(x * w), int(y * h)] for x, y in zone.polygon], dtype=np.int32)
        cv2.polylines(canvas, [pts], isClosed=True, color=(0, 165, 255), thickness=2)
        x1, y1, x2, y2 = (int(round(v)) for v in track.bbox_xyxy)
        cv2.rectangle(canvas, (x1, y1), (x2, y2), (0, 0, 255), 2)
        out_path = self.evidence_dir / f"{event_id}.jpg"
        cv2.imwrite(str(out_path), canvas)
        return str(out_path)
