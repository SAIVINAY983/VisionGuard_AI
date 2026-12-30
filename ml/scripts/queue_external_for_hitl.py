"""Queue the 25 external images into VisionGuard Annotation Studio with draft model predictions."""

from __future__ import annotations

import os
import sys
from pathlib import Path

import cv2
import httpx

REPO_ROOT = Path(__file__).resolve().parents[2]
if str(REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(REPO_ROOT))

from ml.inference.onnx_engine import PPEInferenceEngine

GATEWAY_URL = "http://localhost:3001"


def main() -> int:
    ext_dir = Path("data/external-test/images")
    imgs = sorted(ext_dir.glob("*"))
    if not imgs:
        print("No external images found in data/external-test/images")
        return 1

    engine = PPEInferenceEngine(
        "ml/models/v1_yolo11n_25ep/best.onnx",
        conf_threshold=0.25,
        iou_threshold=0.45,
        intra_op_num_threads=6,
        inter_op_num_threads=1,
    )

    with httpx.Client(timeout=20.0) as client:
        tok = client.post(
            f"{GATEWAY_URL}/api/auth/login",
            json={
                "email": os.environ.get("DEMO_OFFICER_EMAIL", "officer@visionguard.local"),
                "password": os.environ.get("DEMO_OFFICER_PASSWORD", "Officer@VisionGuard1"),
            },
        ).json()["access_token"]
        hdr = {"Authorization": f"Bearer {tok}"}

        existing = client.get(f"{GATEWAY_URL}/api/annotations").json()
        existing_paths = {item["image_path"] for item in existing}

        queued = 0
        for img_p in imgs:
            ev_rel = f"data/evidence/{img_p.name}"
            if ev_rel in existing_paths:
                continue
            bgr = cv2.imread(str(img_p))
            if bgr is None:
                continue
            h, w = bgr.shape[:2]
            res = engine.predict_image(bgr)
            preds = [
                {
                    "class_id": d.class_id,
                    "x_center": round((d.bbox_xyxy[0] + d.bbox_xyxy[2]) / (2.0 * w), 6),
                    "y_center": round((d.bbox_xyxy[1] + d.bbox_xyxy[3]) / (2.0 * h), 6),
                    "width": round((d.bbox_xyxy[2] - d.bbox_xyxy[0]) / float(w), 6),
                    "height": round((d.bbox_xyxy[3] - d.bbox_xyxy[1]) / float(h), 6),
                }
                for d in res.detections
            ]
            r = client.post(
                f"{GATEWAY_URL}/api/annotations",
                headers=hdr,
                json={
                    "source_id": "external-test-candidate",
                    "image_path": ev_rel,
                    "model_predictions": preds,
                    "notes": "Draft model predictions from v1_yolo11n_25ep; awaiting human review",
                },
            )
            r.raise_for_status()
            queued += 1

        print(f"Queued {queued} external images for human review in /annotation-studio.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
