# Dataset Quality, Annotation Workflow & Preprocessing Decisions

## 1. Class Imbalance & Small-Object Analysis

Based on the verified Phase 1 statistics in [dataset-report.md](dataset-report.md) (1,000 images, 14,863 bounding boxes across 12 classes):

### Class Imbalance
- **Majority vs. Minority Ratio**: `boots` has `2,484` boxes (`16.71%`), whereas `no_goggle` has `347` boxes (`2.33%`), a **7.16:1** imbalance ratio.
- **Safety-Critical Violation Classes**:
  - `no_gloves`: `1,042` boxes (`7.01%`)
  - `no_helmet`: `813` boxes (`5.47%`)
  - `no_boots`: `747` boxes (`5.03%`)
  - `no_vest`: `567` boxes (`3.81%`)
  - `no_goggle`: `347` boxes (`2.33%`)
- **Impact & Mitigation**: Because violation classes (`no_vest`, `no_helmet`, `no_goggle`) have substantially fewer instances than compliant classes (`boots`, `gloves`, `vest`, `helmet`), training uses **mosaic augmentation** and **YOLOv11's built-in box/class/DFL loss** without dropping minority classes, and evaluation tracks **per-class AP** explicitly rather than relying solely on macro `mAP`.

### Small-Object Detection Challenges
- **Normalized Box Area**: Median normalized bounding box area is `0.00458` (~0.46% of image area), while mean is `0.04004`.
- At `640x640` input resolution, `0.46%` area corresponds to roughly `43x43 px` — and for distant workers, `goggles`, `no_goggle`, `gloves`, and `helmet` can be `< 20x20 px`.
- **Mitigation**:
  - Use **letterbox resizing** (`640x640`, stride `32`, pad color `(114, 114, 114)`) to preserve aspect ratio without distorting small PPE items.
  - Keep `mosaic=1.0` during early/mid epochs (disabled in the final 10 epochs via `close_mosaic=10`) so small objects appear at varied scales.

---

## 2. Manual Annotation Workflow (CVAT / LabelImg) for Independent Test Set

To evaluate real-world generalization without leaking validation data, collect **20–30 independent real-world construction/industrial images** (e.g., from open Creative Commons sources or locally captured site photos) and annotate them manually.

### Recommended Tool: CVAT (Free / Open-Source Web or Docker)
1. **Create Project**:
   - Open CVAT (`https://app.cvat.ai` free tier or local Docker `cvat/server`).
   - Create a project named `VisionGuard-External-Test` and add the exact **12 labels** in order (`0: helmet` through `11: no_vest`).
2. **Create Task & Upload**:
   - Upload the 20–30 independent images (`.jpg`/`.png`), ensuring none overlap with `construction-ppe`.
3. **Annotation Guidelines**:
   - Draw tight bounding boxes around visible PPE and visible missing-PPE regions.
   - **Occlusion rule** (matching Ultralytics Construction-PPE convention): Only label `no_helmet`, `no_vest`, `no_goggle`, `no_gloves`, or `no_boots` when the corresponding body region (head, torso, eyes, hands, feet) is **clearly visible** and lacks PPE. Do **not** label occluded body parts as missing PPE.
4. **Export**:
   - Export annotations in **YOLO 1.1** format (`obj_train_data/` + `obj.names` + `.txt` files).
   - Place images in `data/external-test/images/` and labels in `data/external-test/labels/`.

### Alternative Tool: LabelImg (Lightweight Desktop)
1. Install locally: `py -m pip install labelImg` and launch `labelImg`.
2. Switch format from `PascalVOC` to **`YOLO`**.
3. Load a `classes.txt` containing the exact 12 class names (`helmet`, `gloves`, `vest`, `boots`, `goggles`, `Person`, `no_helmet`, `no_goggle`, `no_gloves`, `no_boots`, `forklift`, `no_vest`).
4. Annotate each image and save `.txt` labels alongside images.

---

## 3. Data Leakage Prevention Protocol

1. **Zero Overlap Between Splits**:
   - Before adding any external test image, compute its **SHA-256** and **64-bit dHash** and verify zero matches against all `800` `train` and `200` `val` images using `ml/scripts/validate_dataset.py`.
2. **Strict Metric Separation**:
   - `val` (`200` images) is used **only** for hyperparameter tuning, early stopping, and checkpoint selection (`best.pt`).
   - `external-test` (`20–30` independent images) is **never** seen during training or threshold tuning and is reported separately from `val` metrics.

---

## 4. Preprocessing & Augmentation Decisions

| Parameter | Value | Rationale |
| --- | --- | --- |
| `imgsz` | `640` | Standard YOLO input size balancing small-object recall and CPU ONNX Runtime latency |
| Resizing | Letterbox (aspect-preserving, pad `114`) | Prevents stretching/squashing of helmets, vests, and forklifts |
| Normalization | `pixel / 255.0`, `RGB`, `NCHW` `float32` | Matches Ultralytics YOLO training and ONNX export graph |
| `fliplr` | `0.5` | Horizontal flip is physically valid for workers and PPE |
| `flipud` | `0.0` | **Disabled**: upside-down workers/helmets/boots do not occur in standard CCTV/site cameras |
| `mosaic` | `1.0` (`close_mosaic=10`) | Improves small-object & multi-person scene detection; disabled in last 10 epochs for clean box refinement |
| `hsv_h / s / v` | `0.015 / 0.7 / 0.4` | Simulates outdoor/indoor lighting and high-visibility vest color variations |
