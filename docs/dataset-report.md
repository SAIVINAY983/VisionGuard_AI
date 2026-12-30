# Construction-PPE Dataset Report

## 1. Overview

- **Dataset**: Ultralytics Construction-PPE
- **Total Images**: 1,000
- **Total Bounding Boxes**: 14,863
- **Number of Classes**: 12

## 2. Split Breakdown

| Split | Images | Total Boxes | Min Boxes/Img | Max Boxes/Img | Mean Boxes/Img | Median Boxes/Img |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| `train` | 800 | 11,902 | 1 | 76 | 14.88 | 12.0 |
| `val` | 200 | 2,961 | 7 | 61 | 14.80 | 10.0 |

## 3. Image Resolution & Format Summary

- **Width (px)**: min `1152`, median `2048`, max `2048`
- **Height (px)**: min `848`, median `1360`, max `2048`
- **Orientations**: {'landscape': 577, 'portrait': 282, 'square': 141}
- **Formats**: {'JPEG': 1000}

## 4. Annotation Statistics

- **Boxes per image**: min `1`, median `12.0`, mean `14.86`, max `76`
- **Normalized bounding box area**: mean `0.04004`, median `0.00458`

## 5. Class Distribution

| ID | Class Name | Train Boxes | Val Boxes | Total Boxes | Share (%) | Images Containing Class |
| ---: | --- | ---: | ---: | ---: | ---: | ---: |
| 0 | `helmet` | 1,282 | 294 | 1,576 | 10.60% | 759 |
| 1 | `gloves` | 1,548 | 381 | 1,929 | 12.98% | 682 |
| 2 | `vest` | 1,476 | 340 | 1,816 | 12.22% | 801 |
| 3 | `boots` | 2,003 | 481 | 2,484 | 16.71% | 731 |
| 4 | `goggles` | 612 | 139 | 751 | 5.05% | 539 |
| 5 | `Person` | 1,962 | 481 | 2,443 | 16.44% | 991 |
| 6 | `no_helmet` | 634 | 179 | 813 | 5.47% | 428 |
| 7 | `no_goggle` | 265 | 82 | 347 | 2.33% | 283 |
| 8 | `no_gloves` | 839 | 203 | 1,042 | 7.01% | 434 |
| 9 | `no_boots` | 569 | 178 | 747 | 5.03% | 315 |
| 10 | `forklift` | 275 | 73 | 348 | 2.34% | 247 |
| 11 | `no_vest` | 437 | 130 | 567 | 3.81% | 384 |

## 6. Data Integrity Validation Summary

| Check | Count |
| --- | ---: |
| `corrupt_images_count` | 0 |
| `missing_labels_count` | 0 |
| `orphan_labels_count` | 0 |
| `empty_label_files_count` | 0 |
| `invalid_boxes_count` | 0 |
| `exact_duplicate_groups_count` | 0 |
| `perceptual_duplicate_groups_count` | 0 |
