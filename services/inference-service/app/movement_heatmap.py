"""Anonymous spatial worker movement heatmap and trail aggregator."""

from __future__ import annotations

from collections import deque
from typing import Any, Sequence

import numpy as np

from app.tracker import TrackedObject
from app.zone_detector import worker_foot_anchor


class MovementHeatmapAggregator:
    """Aggregates anonymous temporary track foot-anchors into a normalized spatial grid."""

    def __init__(self, grid_cols: int = 12, grid_rows: int = 8) -> None:
        self.grid_cols = grid_cols
        self.grid_rows = grid_rows
        self._grids: dict[str, np.ndarray] = {}
        self._trails: dict[str, dict[int, deque[tuple[float, float]]]] = {}

    def record(
        self,
        camera_id: str,
        tracks: Sequence[TrackedObject],
        image_shape: tuple[int, int],
    ) -> None:
        grid = self._grids.setdefault(
            camera_id, np.zeros((self.grid_rows, self.grid_cols), dtype=np.int64)
        )
        cam_trails = self._trails.setdefault(camera_id, {})

        for tr in tracks:
            nx, ny = worker_foot_anchor(tr.bbox_xyxy, image_shape)
            gx = min(self.grid_cols - 1, max(0, int(nx * self.grid_cols)))
            gy = min(self.grid_rows - 1, max(0, int(ny * self.grid_rows)))
            grid[gy, gx] += 1

            trail = cam_trails.get(tr.track_id)
            if trail is None:
                trail = deque(maxlen=20)
                cam_trails[tr.track_id] = trail
            trail.append((round(nx, 4), round(ny, 4)))

    def get_snapshot(self, camera_id: str) -> dict[str, Any]:
        grid = self._grids.get(
            camera_id, np.zeros((self.grid_rows, self.grid_cols), dtype=np.int64)
        )
        trails = self._trails.get(camera_id, {})
        return {
            "camera_id": camera_id,
            "grid_cols": self.grid_cols,
            "grid_rows": self.grid_rows,
            "grid": grid.tolist(),
            "trails": {str(tid): list(pts) for tid, pts in trails.items()},
        }
