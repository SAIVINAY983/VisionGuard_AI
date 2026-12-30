"""Per-camera ByteTrack multi-object tracker and PPE-to-worker association."""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Optional, Sequence

import numpy as np

from ml.inference.base import Detection


def _iou_matrix(boxes_a: np.ndarray, boxes_b: np.ndarray) -> np.ndarray:
    """Compute pairwise IoU matrix between (N, 4) and (M, 4) xyxy boxes."""
    if len(boxes_a) == 0 or len(boxes_b) == 0:
        return np.zeros((len(boxes_a), len(boxes_b)), dtype=np.float32)

    x1 = np.maximum(boxes_a[:, None, 0], boxes_b[None, :, 0])
    y1 = np.maximum(boxes_a[:, None, 1], boxes_b[None, :, 1])
    x2 = np.minimum(boxes_a[:, None, 2], boxes_b[None, :, 2])
    y2 = np.minimum(boxes_a[:, None, 3], boxes_b[None, :, 3])

    inter = np.maximum(0.0, x2 - x1) * np.maximum(0.0, y2 - y1)
    area_a = np.maximum(0.0, boxes_a[:, 2] - boxes_a[:, 0]) * np.maximum(
        0.0, boxes_a[:, 3] - boxes_a[:, 1]
    )
    area_b = np.maximum(0.0, boxes_b[:, 2] - boxes_b[:, 0]) * np.maximum(
        0.0, boxes_b[:, 3] - boxes_b[:, 1]
    )
    union = area_a[:, None] + area_b[None, :] - inter
    return np.where(union > 0, inter / union, 0.0)


def _greedy_match(
    iou_mat: np.ndarray, thresh: float
) -> tuple[list[tuple[int, int]], list[int], list[int]]:
    """Greedy maximum-IoU bipartite matching above thresh."""
    n, m = iou_mat.shape
    if n == 0 or m == 0:
        return [], list(range(n)), list(range(m))

    matches: list[tuple[int, int]] = []
    used_r: set[int] = set()
    used_c: set[int] = set()

    # Sort all candidate pairs by descending IoU
    flat_indices = np.argsort(-iou_mat, axis=None)
    for flat_idx in flat_indices:
        r = int(flat_idx // m)
        c = int(flat_idx % m)
        if iou_mat[r, c] < thresh:
            break
        if r not in used_r and c not in used_c:
            matches.append((r, c))
            used_r.add(r)
            used_c.add(c)

    unmatched_r = [i for i in range(n) if i not in used_r]
    unmatched_c = [j for j in range(m) if j not in used_c]
    return matches, unmatched_r, unmatched_c


@dataclass
class TrackedObject:
    """Temporary per-camera tracked worker state (not a biometric identity)."""

    track_id: int
    bbox_xyxy: tuple[float, float, float, float]
    confidence: float
    frame_id: int
    hits: int = 1
    age: int = 0
    lost_frames: int = 0
    velocity_xy: tuple[float, float] = (0.0, 0.0)
    associated_ppe: list[str] = field(default_factory=list)

    def predict(self) -> tuple[float, float, float, float]:
        vx, vy = self.velocity_xy
        x1, y1, x2, y2 = self.bbox_xyxy
        return (x1 + vx, y1 + vy, x2 + vx, y2 + vy)

    def update(self, new_box: tuple[float, float, float, float], conf: float, frame_id: int) -> None:
        ox1, oy1, ox2, oy2 = self.bbox_xyxy
        ocx, ocy = (ox1 + ox2) / 2.0, (oy1 + oy2) / 2.0
        ncx, ncy = (new_box[0] + new_box[2]) / 2.0, (new_box[1] + new_box[3]) / 2.0
        vx = 0.5 * self.velocity_xy[0] + 0.5 * (ncx - ocx)
        vy = 0.5 * self.velocity_xy[1] + 0.5 * (ncy - ocy)
        self.velocity_xy = (vx, vy)
        self.bbox_xyxy = new_box
        self.confidence = conf
        self.frame_id = frame_id
        self.hits += 1
        self.lost_frames = 0
        self.associated_ppe = []


class ByteTracker:
    """Two-stage ByteTrack multi-object tracker for Person detections."""

    def __init__(
        self,
        track_high_thresh: float = 0.40,
        track_low_thresh: float = 0.15,
        match_thresh: float = 0.25,
        track_buffer: int = 15,
    ) -> None:
        self.track_high_thresh = float(track_high_thresh)
        self.track_low_thresh = float(track_low_thresh)
        self.match_thresh = float(match_thresh)
        self.track_buffer = int(track_buffer)
        self._next_id = 1
        self._tracks: list[TrackedObject] = []
        self._frame_id = 0

    @property
    def active_tracks(self) -> list[TrackedObject]:
        return [t for t in self._tracks if t.lost_frames == 0]

    def update(self, person_detections: Sequence[Detection]) -> list[TrackedObject]:
        """Update tracker with Person detections for the current frame."""
        self._frame_id += 1

        # Predict next positions for existing tracks
        pred_boxes = np.array(
            [t.predict() for t in self._tracks], dtype=np.float32
        ) if self._tracks else np.zeros((0, 4), dtype=np.float32)

        high_dets = [d for d in person_detections if d.confidence >= self.track_high_thresh]
        low_dets = [
            d
            for d in person_detections
            if self.track_low_thresh <= d.confidence < self.track_high_thresh
        ]

        # Stage 1: Match high-confidence detections against all existing tracks
        high_boxes = (
            np.array([d.bbox_xyxy for d in high_dets], dtype=np.float32)
            if high_dets
            else np.zeros((0, 4), dtype=np.float32)
        )
        iou1 = _iou_matrix(pred_boxes, high_boxes)
        matched1, unm_tracks1, unm_high = _greedy_match(iou1, self.match_thresh)

        for t_idx, d_idx in matched1:
            self._tracks[t_idx].update(
                high_dets[d_idx].bbox_xyxy, high_dets[d_idx].confidence, self._frame_id
            )

        # Stage 2: Match low-confidence detections against remaining unmatched tracks
        rem_tracks = [self._tracks[i] for i in unm_tracks1]
        rem_boxes = (
            np.array([t.predict() for t in rem_tracks], dtype=np.float32)
            if rem_tracks
            else np.zeros((0, 4), dtype=np.float32)
        )
        low_boxes = (
            np.array([d.bbox_xyxy for d in low_dets], dtype=np.float32)
            if low_dets
            else np.zeros((0, 4), dtype=np.float32)
        )
        iou2 = _iou_matrix(rem_boxes, low_boxes)
        matched2, unm_tracks2, _ = _greedy_match(iou2, self.match_thresh)

        for rt_idx, d_idx in matched2:
            rem_tracks[rt_idx].update(
                low_dets[d_idx].bbox_xyxy, low_dets[d_idx].confidence, self._frame_id
            )

        # Mark remaining unmatched tracks as lost
        for rt_idx in unm_tracks2:
            tr = rem_tracks[rt_idx]
            tr.lost_frames += 1
            tr.age += 1

        # Create new tracks for unmatched high-confidence detections
        for d_idx in unm_high:
            det = high_dets[d_idx]
            self._tracks.append(
                TrackedObject(
                    track_id=self._next_id,
                    bbox_xyxy=det.bbox_xyxy,
                    confidence=det.confidence,
                    frame_id=self._frame_id,
                )
            )
            self._next_id += 1

        # Expire tracks beyond track_buffer
        self._tracks = [t for t in self._tracks if t.lost_frames <= self.track_buffer]
        return self.active_tracks


HEAD_CLASSES = frozenset({"helmet", "no_helmet", "goggles", "no_goggle"})
TORSO_CLASSES = frozenset({"vest", "no_vest"})


def associate_ppe_to_tracks(
    tracks: Sequence[TrackedObject],
    all_detections: Sequence[Detection],
    min_containment: float = 0.40,
) -> dict[int, int]:
    """Associate PPE / violation detections to active Person tracks.

    Returns a mapping `{detection_index: track_id}` using containment ratio
    plus vertical region priors (head items in upper 45%, torso items in middle 20-80%)
    so overlapping workers in crowded scenes associate accurately.
    """
    mapping: dict[int, int] = {}
    if not tracks:
        return mapping

    for det_idx, det in enumerate(all_detections):
        if det.class_name in {"Person", "forklift"}:
            continue

        dx1, dy1, dx2, dy2 = det.bbox_xyxy
        d_area = max(1e-6, (dx2 - dx1) * (dy2 - dy1))
        dcx, dcy = (dx1 + dx2) / 2.0, (dy1 + dy2) / 2.0

        best_score = 0.0
        best_track: Optional[TrackedObject] = None

        for tr in tracks:
            px1, py1, px2, py2 = tr.bbox_xyxy
            ph = max(1e-6, py2 - py1)

            ix1 = max(dx1, px1)
            iy1 = max(dy1, py1)
            ix2 = min(dx2, px2)
            iy2 = min(dy2, py2)
            inter = max(0.0, ix2 - ix1) * max(0.0, iy2 - iy1)
            containment = inter / d_area
            if containment < min_containment:
                continue

            # Vertical region prior
            rel_y = (dcy - py1) / ph
            region_bonus = 1.0
            if det.class_name in HEAD_CLASSES:
                region_bonus = 1.25 if 0.0 <= rel_y <= 0.45 else 0.7
            elif det.class_name in TORSO_CLASSES:
                region_bonus = 1.25 if 0.15 <= rel_y <= 0.80 else 0.75

            score = containment * region_bonus
            if score > best_score:
                best_score = score
                best_track = tr

        if best_track is not None:
            mapping[det_idx] = best_track.track_id
            best_track.associated_ppe.append(det.class_name)

    return mapping
