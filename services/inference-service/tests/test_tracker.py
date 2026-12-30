"""Unit tests for ByteTracker lifecycle, two-stage matching, and PPE-to-worker association."""

from __future__ import annotations

import sys
from pathlib import Path

SERVICE_DIR = Path(__file__).resolve().parents[1]
REPO_ROOT = Path(__file__).resolve().parents[3]
for p in (str(REPO_ROOT), str(SERVICE_DIR)):
    if p not in sys.path:
        sys.path.insert(0, p)

from ml.inference.base import Detection
from app.tracker import ByteTracker, associate_ppe_to_tracks


def test_bytetrack_lifecycle_low_conf_recovery_and_expiration() -> None:
    tracker = ByteTracker(
        track_high_thresh=0.4,
        track_low_thresh=0.15,
        match_thresh=0.3,
        track_buffer=2,
    )

    # Frame 1: High-conf person creates track_id=1
    t1 = tracker.update([Detection(5, "Person", 0.85, (100, 100, 200, 300))])
    assert len(t1) == 1
    assert t1[0].track_id == 1

    # Frame 2: Low-conf person (0.25) recovered via Stage 2 ByteTrack matching
    t2 = tracker.update([Detection(5, "Person", 0.25, (105, 100, 205, 300))])
    assert len(t2) == 1
    assert t2[0].track_id == 1
    assert t2[0].hits == 2

    # Frames 3, 4, 5: Missing -> lost_frames increments; expires after track_buffer=2
    assert len(tracker.update([])) == 0
    assert len(tracker.update([])) == 0
    assert len(tracker.update([])) == 0

    # Frame 6: New detection gets track_id=2 (previous expired)
    t6 = tracker.update([Detection(5, "Person", 0.90, (105, 100, 205, 300))])
    assert len(t6) == 1
    assert t6[0].track_id == 2


def test_ppe_association_in_overlapping_crowd() -> None:
    tracker = ByteTracker()
    # Two overlapping workers side-by-side
    w1 = Detection(5, "Person", 0.90, (50, 50, 170, 350))
    w2 = Detection(5, "Person", 0.88, (140, 60, 260, 360))
    tracks = tracker.update([w1, w2])
    assert len(tracks) == 2

    helmet_w1 = Detection(0, "helmet", 0.92, (85, 55, 130, 95))
    no_helmet_w2 = Detection(6, "no_helmet", 0.85, (180, 65, 225, 105))
    vest_w1 = Detection(2, "vest", 0.91, (75, 130, 145, 220))

    all_dets = [w1, w2, helmet_w1, no_helmet_w2, vest_w1]
    assoc = associate_ppe_to_tracks(tracks, all_dets)

    assert assoc[2] == tracks[0].track_id  # helmet -> worker 1
    assert assoc[3] == tracks[1].track_id  # no_helmet -> worker 2
    assert assoc[4] == tracks[0].track_id  # vest -> worker 1
