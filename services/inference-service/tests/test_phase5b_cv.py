"""Unit tests for Phase 5B CV modules: EvidenceBuffer, ForkliftProximity, CameraHealth, Heatmaps."""

from __future__ import annotations

import sys
import time
from pathlib import Path

import numpy as np

SERVICE_DIR = Path(__file__).resolve().parents[1]
REPO_ROOT = Path(__file__).resolve().parents[3]
for p in (str(REPO_ROOT), str(SERVICE_DIR)):
    if p not in sys.path:
        sys.path.insert(0, p)

from ml.inference.base import Detection
from app.camera_health import CameraHealthMonitor
from app.evidence_buffer import RollingEvidenceManager
from app.forklift_proximity import ForkliftProximityMonitor, normalized_proximity_ratio
from app.movement_heatmap import MovementHeatmapAggregator
from app.tracker import TrackedObject


def test_rolling_evidence_buffer_clip_and_retention(tmp_path: Path) -> None:
    mgr = RollingEvidenceManager(
        evidence_dir=tmp_path, max_buffer_frames=6, max_storage_mb=0.001, retention_hours=24
    )
    frame = np.zeros((120, 160, 3), dtype=np.uint8)
    for _ in range(8):
        mgr.push_frame("cam-1", frame)

    clip_path = mgr.save_clip("cam-1", "evt-1", fps=4.0)
    assert clip_path is not None

    # Create old file and test retention age cleanup
    old_file = tmp_path / "old.jpg"
    old_file.write_bytes(b"abc")
    removed = mgr.enforce_retention(now_ts=time.time() + 100_000)
    assert removed >= 1
    assert not old_file.exists()


def test_forklift_proximity_heuristic_and_cooldown() -> None:
    mon = ForkliftProximityMonitor(threshold_ratio=1.2, confirm_frames=2, cooldown_seconds=30.0)
    person = TrackedObject(track_id=1, bbox_xyxy=(100, 100, 180, 260), confidence=0.9, frame_id=1)
    forklift = Detection(10, "forklift", 0.92, (160, 120, 320, 280))

    assert normalized_proximity_ratio(person.bbox_xyxy, forklift.bbox_xyxy) < 1.2
    assert mon.evaluate("cam-1", [person], [forklift], now_monotonic=10.0) == []
    alerts = mon.evaluate("cam-1", [person], [forklift], now_monotonic=11.0)
    assert len(alerts) == 1
    assert alerts[0].person_track_id == 1
    # Cooldown suppresses 3rd frame
    assert mon.evaluate("cam-1", [person], [forklift], now_monotonic=12.0) == []


def test_camera_health_detects_dark_and_frozen_frames() -> None:
    hm = CameraHealthMonitor(frozen_confirm=3, anomaly_confirm=3, cooldown_seconds=60.0)
    dark = np.zeros((90, 160, 3), dtype=np.uint8)
    issues_all = []
    for i in range(4):
        issues_all.extend(hm.evaluate_frame("cam-h", dark, latency_ms=25.0, now_monotonic=10.0 + i))
    types = {iss.issue_type for iss in issues_all}
    assert "dark_frame" in types
    assert "frozen_frame" in types


def test_movement_heatmap_aggregation() -> None:
    agg = MovementHeatmapAggregator(grid_cols=10, grid_rows=10)
    tr = TrackedObject(track_id=7, bbox_xyxy=(450, 200, 550, 500), confidence=0.9, frame_id=1)
    agg.record("cam-m", [tr], (1000, 1000))
    snap = agg.get_snapshot("cam-m")
    assert snap["grid"][5][5] == 1
    assert "7" in snap["trails"]
