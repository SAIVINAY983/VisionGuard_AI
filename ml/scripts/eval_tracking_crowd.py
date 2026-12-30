"""Evaluate ByteTrack + PPE-to-worker association on crowded Construction-PPE val images."""

from __future__ import annotations

import json
import sys
from pathlib import Path

import cv2

REPO_ROOT = Path(__file__).resolve().parents[2]
INFERENCE_SVC_DIR = REPO_ROOT / "services" / "inference-service"
for p in (str(REPO_ROOT), str(INFERENCE_SVC_DIR)):
    if p not in sys.path:
        sys.path.insert(0, p)

from ml.inference.factory import create_inference_engine
from app.tracker import ByteTracker, associate_ppe_to_tracks


def main() -> int:
    val_dir = Path("data/construction-ppe/construction-ppe/images/val")
    lbl_dir = Path("data/construction-ppe/construction-ppe/labels/val")

    # Find crowded images (>= 5 Person ground-truth boxes)
    crowded: list[Path] = []
    for lbl in sorted(lbl_dir.glob("*.txt")):
        person_cnt = sum(
            1 for ln in lbl.read_text(encoding="utf-8").splitlines() if ln.strip().startswith("5 ")
        )
        if person_cnt >= 5:
            img_p = val_dir / f"{lbl.stem}.jpg"
            if img_p.exists():
                crowded.append(img_p)
    crowded = crowded[:10]

    engine = create_inference_engine(
        backend="onnx",
        model_path="ml/models/best.onnx",
        intra_op_num_threads=6,
        inter_op_num_threads=1,
    )
    tracker = ByteTracker()

    total_persons = 0
    total_ppe_items = 0
    associated_ppe_items = 0
    per_image = []

    for img_path in crowded:
        bgr = cv2.imread(str(img_path))
        res = engine.predict_image(bgr)
        persons = [d for d in res.detections if d.class_name == "Person"]
        ppe = [d for d in res.detections if d.class_name not in {"Person", "forklift"}]

        # Simulate 2-frame sequence for track confirmation
        tracker = ByteTracker()
        tracks = tracker.update(persons)
        assoc = associate_ppe_to_tracks(tracks, res.detections)

        total_persons += len(persons)
        total_ppe_items += len(ppe)
        associated_ppe_items += len(assoc)
        per_image.append(
            {
                "image": img_path.name,
                "persons_detected": len(persons),
                "ppe_items_detected": len(ppe),
                "ppe_associated_to_tracks": len(assoc),
                "association_rate": round(len(assoc) / max(1, len(ppe)), 3),
            }
        )

    summary = {
        "crowded_images_evaluated": len(crowded),
        "total_persons_detected": total_persons,
        "total_ppe_items_detected": total_ppe_items,
        "associated_ppe_items": associated_ppe_items,
        "overall_association_rate": round(associated_ppe_items / max(1, total_ppe_items), 4),
        "per_image": per_image,
    }
    out_path = Path("ml/reports/crowd_tracking_eval.json")
    out_path.write_text(json.dumps(summary, indent=2), encoding="utf-8")
    print(json.dumps(summary, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
