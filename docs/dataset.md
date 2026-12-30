# Dataset Documentation: Ultralytics Construction-PPE

## 1. Source & Attribution

- **Dataset Name**: Ultralytics Construction-PPE
- **Official Archive URL**: `https://github.com/ultralytics/assets/releases/download/v0.0.0/construction-ppe.zip`
- **Documentation**: `https://docs.ultralytics.com/datasets/detect/construction-ppe`
- **Platform**: `https://platform.ultralytics.com/ultralytics/datasets/construction-ppe`
- **Archive Size**: 617.66 MB
- **Archive SHA-256**: `e5817aa9c73f33e525d76ca6bc6af4e4eac9dcea9bcfef1cfd1a71c09fbc1232`
- **License**: **Creative Commons Attribution 4.0 International (CC BY 4.0)** (`https://creativecommons.org/licenses/by/4.0/`)
- **Attribution**: Ultralytics Construction-PPE Dataset, Ultralytics team, November 2026, CC BY 4.0.

## 2. Directory Structure & Annotation Format

After running `ml/scripts/download_dataset.py`, the dataset is extracted under `data/construction-ppe/construction-ppe/`:

```text
data/construction-ppe/construction-ppe/
├── data.yaml
├── LICENSE.txt
├── README.md
├── manifest.jsonl
├── images/
│   ├── train/
│   └── val/
└── labels/
    ├── train/
    └── val/
```

### Annotation Format (YOLO Detection)
Each `.txt` file in `labels/<split>/` corresponds to an image stem in `images/<split>/`. Each row follows standard normalized YOLO object detection format:

```text
<class_id> <x_center> <y_center> <width> <height>
```

All coordinates are normalized to `[0.0, 1.0]` relative to image width and height.

## 3. Class Taxonomy (12 Classes)

Defined in `data.yaml`:

| Class ID | Class Name | Category |
| ---: | --- | --- |
| 0 | `helmet` | PPE Present |
| 1 | `gloves` | PPE Present |
| 2 | `vest` | PPE Present |
| 3 | `boots` | PPE Present |
| 4 | `goggles` | PPE Present |
| 5 | `Person` | Subject |
| 6 | `no_helmet` | PPE Violation |
| 7 | `no_goggle` | PPE Violation |
| 8 | `no_gloves` | PPE Violation |
| 9 | `no_boots` | PPE Violation |
| 10 | `forklift` | Industrial Equipment |
| 11 | `no_vest` | PPE Violation |

## 4. Preparation & Validation Pipeline

1. **Download & Extraction** (`ml/scripts/download_dataset.py`):
   - Streams the official archive from GitHub Releases, computes SHA-256, and extracts into `data/construction-ppe/`.
2. **Integrity Validation** (`ml/scripts/validate_dataset.py`):
   - Verifies every image using `PIL.Image.verify()` and full pixel decode `PIL.Image.load()`.
   - Checks 1:1 pairing between `images/<split>/` and `labels/<split>/` (missing labels & orphan labels).
   - Validates every bounding box row for 5-field format, valid class ID (`0..11`), finite coordinates, positive dimensions, and normalized bounds `[0, 1]`.
   - Detects exact duplicates (SHA-256) and perceptual duplicates (64-bit dHash).
   - Outputs `ml/reports/validation_report.json`.
3. **Statistical Reporting** (`ml/scripts/generate_dataset_report.py`):
   - Computes image counts, resolution/orientation/format distributions, class distributions per split, and bounding box statistics.
   - Outputs `ml/reports/dataset_report.json` and `docs/dataset-report.md`.
