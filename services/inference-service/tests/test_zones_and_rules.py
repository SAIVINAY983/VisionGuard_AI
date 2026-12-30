"""Tests for point-in-polygon, restricted zone events, deduplication, and safety rules."""

from __future__ import annotations

import sys
from pathlib import Path

SERVICE_DIR = Path(__file__).resolve().parents[1]
REPO_ROOT = Path(__file__).resolve().parents[3]
for p in (str(REPO_ROOT), str(SERVICE_DIR)):
    if p not in sys.path:
        sys.path.insert(0, p)

from app.rule_engine import SafetyRuleConfig, SafetyRuleEngine
from app.tracker import TrackedObject
from app.zone_detector import (
    RestrictedZoneConfig,
    RestrictedZoneDetector,
    point_in_polygon,
    worker_foot_anchor,
)


def test_point_in_polygon_and_anchor() -> None:
    square = [(0.2, 0.2), (0.8, 0.2), (0.8, 0.8), (0.2, 0.8)]
    assert point_in_polygon((0.5, 0.5), square) is True
    assert point_in_polygon((0.1, 0.5), square) is False
    anchor = worker_foot_anchor((100, 100, 300, 400), (500, 1000))
    assert anchor == (0.2, 0.8)


def test_zone_entry_occupancy_cooldown_and_exit() -> None:
    det = RestrictedZoneDetector()
    det.set_zones(
        "cam-1",
        [
            RestrictedZoneConfig(
                zone_id="z1",
                camera_id="cam-1",
                name="Crane Swing Zone",
                polygon=[(0.2, 0.2), (0.8, 0.2), (0.8, 0.8), (0.2, 0.8)],
                cooldown_seconds=30.0,
                confirm_frames=2,
            )
        ],
    )
    # Foot anchor at (0.5, 0.5) inside 1000x1000 image -> bbox (450, 200, 550, 500)
    tr_in = TrackedObject(track_id=1, bbox_xyxy=(450, 200, 550, 500), confidence=0.9, frame_id=1)
    tr_out = TrackedObject(track_id=1, bbox_xyxy=(10, 10, 50, 50), confidence=0.9, frame_id=5)

    # Hit 1 -> no event yet (temporal confirm = 2)
    assert det.evaluate("cam-1", [tr_in], (1000, 1000), now_monotonic=10.0) == []

    # Hit 2 -> zone.entered
    ev2 = det.evaluate("cam-1", [tr_in], (1000, 1000), now_monotonic=11.0)
    assert len(ev2) == 1 and ev2[0].event_type == "zone.entered"

    # Hit 3 within cooldown -> suppressed
    assert det.evaluate("cam-1", [tr_in], (1000, 1000), now_monotonic=15.0) == []

    # Hit 4 after cooldown -> zone.occupied
    ev4 = det.evaluate("cam-1", [tr_in], (1000, 1000), now_monotonic=45.0)
    assert len(ev4) == 1 and ev4[0].event_type == "zone.occupied"

    # Exit -> zone.exited
    ev5 = det.evaluate("cam-1", [tr_out], (1000, 1000), now_monotonic=46.0)
    assert len(ev5) == 1 and ev5[0].event_type == "zone.exited"


def test_safety_rule_engine_controls_active_classes() -> None:
    eng = SafetyRuleEngine()
    assert eng.active_violation_classes("cam-x") == frozenset({"no_helmet", "no_vest"})
    eng.set_rule("cam-x", SafetyRuleConfig(rule_id="r1", camera_id="cam-x", helmet_required=True, vest_required=False))
    assert eng.active_violation_classes("cam-x") == frozenset({"no_helmet"})
