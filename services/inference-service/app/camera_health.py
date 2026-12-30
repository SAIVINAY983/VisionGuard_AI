"""Camera health anomaly detector: frozen, dark, suspected obstruction, and high latency."""

from __future__ import annotations

import time
from dataclasses import dataclass
from datetime import datetime, timezone
from typing import Optional
from uuid import uuid4

import cv2
import numpy as np


@dataclass
class CameraHealthIssue:
    event_id: str
    camera_id: str
    health_status: str  # DEGRADED | UNHEALTHY
    issue_type: str     # frozen_frame | dark_frame | suspected_obstruction | high_latency
    details: dict[str, object]
    timestamp: str


class CameraHealthMonitor:
    """Detects persistent camera feed anomalies with temporal confirmation and cooldown."""

    def __init__(
        self,
        frozen_confirm: int = 8,
        anomaly_confirm: int = 5,
        cooldown_seconds: float = 60.0,
    ) -> None:
        self.frozen_confirm = frozen_confirm
        self.anomaly_confirm = anomaly_confirm
        self.cooldown_seconds = cooldown_seconds
        self._prev_gray: dict[str, np.ndarray] = {}
        self._counters: dict[tuple[str, str], int] = {}
        self._cooldowns: dict[tuple[str, str], float] = {}

    def evaluate_frame(
        self,
        camera_id: str,
        frame_bgr: np.ndarray,
        latency_ms: float,
        now_monotonic: Optional[float] = None,
    ) -> list[CameraHealthIssue]:
        now = time.monotonic() if now_monotonic is None else float(now_monotonic)
        ts_iso = datetime.now(timezone.utc).isoformat()

        small = cv2.resize(frame_bgr, (160, 90))
        gray = cv2.cvtColor(small, cv2.COLOR_BGR2GRAY)
        mean_luma = float(np.mean(gray))
        lap_var = float(cv2.Laplacian(gray, cv2.CV_64F).var())

        is_frozen = False
        prev = self._prev_gray.get(camera_id)
        if prev is not None:
            diff = float(np.mean(cv2.absdiff(gray, prev)))
            is_frozen = diff < 1.5
        self._prev_gray[camera_id] = gray

        checks = [
            ("frozen_frame", is_frozen, self.frozen_confirm, "DEGRADED", {"mean_luma": round(mean_luma, 1)}),
            ("dark_frame", mean_luma < 18.0, self.anomaly_confirm, "DEGRADED", {"mean_luma": round(mean_luma, 1)}),
            (
                "suspected_obstruction",
                lap_var < 15.0 and mean_luma >= 18.0,
                self.anomaly_confirm,
                "DEGRADED",
                {"laplacian_var": round(lap_var, 2)},
            ),
            (
                "high_latency",
                latency_ms > 500.0,
                self.anomaly_confirm,
                "DEGRADED",
                {"latency_ms": round(latency_ms, 1)},
            ),
        ]

        issues: list[CameraHealthIssue] = []
        for issue_type, triggered, threshold, status, details in checks:
            key = (camera_id, issue_type)
            if triggered:
                cnt = self._counters.get(key, 0) + 1
                self._counters[key] = cnt
                last_t = self._cooldowns.get(key, 0.0)
                if cnt >= threshold and (last_t == 0.0 or (now - last_t) >= self.cooldown_seconds):
                    self._cooldowns[key] = now
                    issues.append(
                        CameraHealthIssue(
                            event_id=str(uuid4()),
                            camera_id=camera_id,
                            health_status=status,
                            issue_type=issue_type,
                            details=details,
                            timestamp=ts_iso,
                        )
                    )
            else:
                self._counters[key] = 0

        return issues
