"""Bounded per-camera rolling frame buffer for pre/post-event MP4 incident replay."""

from __future__ import annotations

import time
from collections import deque
from pathlib import Path
from typing import Optional

import cv2
import numpy as np


class RollingEvidenceManager:
    """Maintains bounded per-camera frame rings and enforces evidence retention limits."""

    def __init__(
        self,
        evidence_dir: str | Path = "data/evidence",
        max_buffer_frames: int = 24,
        max_storage_mb: float = 256.0,
        retention_hours: float = 24.0,
    ) -> None:
        self.evidence_dir = Path(evidence_dir)
        self.clips_dir = self.evidence_dir / "clips"
        self.evidence_dir.mkdir(parents=True, exist_ok=True)
        self.clips_dir.mkdir(parents=True, exist_ok=True)

        self.max_buffer_frames = max(4, int(max_buffer_frames))
        self.max_storage_bytes = int(max_storage_mb * 1024 * 1024)
        self.retention_seconds = float(retention_hours) * 3600.0
        self._buffers: dict[str, deque[np.ndarray]] = {}

    def push_frame(self, camera_id: str, frame_bgr: np.ndarray) -> None:
        buf = self._buffers.get(camera_id)
        if buf is None:
            buf = deque(maxlen=self.max_buffer_frames)
            self._buffers[camera_id] = buf
        buf.append(frame_bgr.copy())

    def save_clip(
        self, camera_id: str, event_id: str, fps: float = 4.0
    ) -> Optional[str]:
        """Write buffered frames for camera_id into an MP4 replay clip."""
        buf = self._buffers.get(camera_id)
        if not buf:
            return None
        frames = list(buf)
        h, w = frames[0].shape[:2]
        out_path = self.clips_dir / f"{event_id}.mp4"
        writer = cv2.VideoWriter(
            str(out_path),
            cv2.VideoWriter_fourcc(*"mp4v"),
            max(1.0, float(fps)),
            (w, h),
        )
        try:
            for fr in frames:
                writer.write(fr)
        finally:
            writer.release()

        self.enforce_retention()
        return str(out_path)

    def enforce_retention(self, now_ts: Optional[float] = None) -> int:
        """Delete evidence files older than retention_seconds or exceeding max_storage_bytes."""
        now = time.time() if now_ts is None else float(now_ts)
        removed = 0
        files: list[tuple[Path, float, int]] = []
        for p in self.evidence_dir.rglob("*"):
            if not p.is_file():
                continue
            st = p.stat()
            if (now - st.st_mtime) > self.retention_seconds:
                p.unlink(missing_ok=True)
                removed += 1
            else:
                files.append((p, st.st_mtime, st.st_size))

        total_bytes = sum(f[2] for f in files)
        if total_bytes > self.max_storage_bytes:
            # Evict oldest files first
            files.sort(key=lambda item: item[1])
            for p, _, sz in files:
                if total_bytes <= self.max_storage_bytes:
                    break
                p.unlink(missing_ok=True)
                total_bytes -= sz
                removed += 1
        return removed
