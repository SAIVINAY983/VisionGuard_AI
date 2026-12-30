"""Generate training/validation loss curves from results.csv and validation plots."""

from __future__ import annotations

import argparse
import csv
import shutil
from pathlib import Path
from typing import Optional

import matplotlib.pyplot as plt
import yaml


def plot_training_curves(results_csv: Path, out_png: Path) -> None:
    """Plot train/val losses and precision/recall/mAP curves from Ultralytics results.csv."""
    rows: list[dict[str, float]] = []
    with results_csv.open("r", encoding="utf-8") as fh:
        reader = csv.DictReader(fh)
        for row in reader:
            rows.append({k.strip(): float(v.strip()) for k, v in row.items()})

    epochs = [r["epoch"] for r in rows]
    fig, axes = plt.subplots(2, 3, figsize=(15, 8))
    fig.suptitle("VisionGuard AI — YOLO11n Training & Validation Curves (25 Epochs)", fontsize=14)

    panels = [
        ("train/box_loss", "val/box_loss", "Box Loss"),
        ("train/cls_loss", "val/cls_loss", "Classification Loss"),
        ("train/dfl_loss", "val/dfl_loss", "DFL Loss"),
        ("metrics/precision(B)", None, "Validation Precision"),
        ("metrics/recall(B)", None, "Validation Recall"),
        ("metrics/mAP50(B)", "metrics/mAP50-95(B)", "Validation mAP"),
    ]

    for ax, (k1, k2, title) in zip(axes.flat, panels):
        ax.plot(epochs, [r[k1] for r in rows], label=k1, marker="o", markersize=3)
        if k2 is not None:
            ax.plot(epochs, [r[k2] for r in rows], label=k2, marker="s", markersize=3)
        ax.set_title(title)
        ax.set_xlabel("Epoch")
        ax.grid(True, linestyle="--", alpha=0.4)
        ax.legend(fontsize=8)

    plt.tight_layout()
    out_png.parent.mkdir(parents=True, exist_ok=True)
    plt.savefig(out_png, dpi=150)
    plt.close(fig)
    print(f"Saved training curves to {out_png}")


def generate_val_plots(pt_path: Path, data_yaml: Path, out_dir: Path) -> None:
    """Run Ultralytics val() on CPU to generate confusion matrix and PR curves."""
    from ultralytics import YOLO

    # Write a temporary data.yaml with resolved absolute path
    cfg = yaml.safe_load(data_yaml.read_text(encoding="utf-8"))
    cfg["path"] = str(data_yaml.parent.resolve())
    tmp_yaml = out_dir / "_tmp_data.yaml"
    tmp_yaml.parent.mkdir(parents=True, exist_ok=True)
    tmp_yaml.write_text(yaml.safe_dump(cfg, sort_keys=False), encoding="utf-8")

    try:
        model = YOLO(str(pt_path))
        val_res = model.val(
            data=str(tmp_yaml),
            imgsz=640,
            device="cpu",
            plots=True,
            project=str(out_dir),
            name="_val_plots",
            exist_ok=True,
        )
        save_dir = Path(val_res.save_dir)
        for fname in (
            "confusion_matrix.png",
            "confusion_matrix_normalized.png",
            "BoxPR_curve.png",
            "BoxF1_curve.png",
            "BoxP_curve.png",
            "BoxR_curve.png",
        ):
            src = save_dir / fname
            if src.exists():
                shutil.copy2(src, out_dir / fname)
                print(f"Copied {fname} to {out_dir / fname}")
        shutil.rmtree(save_dir, ignore_errors=True)
    finally:
        if tmp_yaml.exists():
            tmp_yaml.unlink()


def main(argv: Optional[list[str]] = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--results-csv", type=Path, default=Path("ml/reports/eval/results.csv"))
    parser.add_argument("--pt", type=Path, default=Path("ml/models/best.pt"))
    parser.add_argument(
        "--data-yaml",
        type=Path,
        default=Path("data/construction-ppe/construction-ppe/data.yaml"),
    )
    parser.add_argument("--out-dir", type=Path, default=Path("ml/reports/eval"))
    args = parser.parse_args(argv)

    plot_training_curves(args.results_csv, args.out_dir / "results.png")
    generate_val_plots(args.pt, args.data_yaml, args.out_dir)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
