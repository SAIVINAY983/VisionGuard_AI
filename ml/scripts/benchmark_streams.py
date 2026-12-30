"""Benchmark 1, 2, and 4 simultaneous camera streams on local CPU."""

from __future__ import annotations

import argparse
import asyncio
import json
import sys
import time
from pathlib import Path
from typing import Any, Optional

import cv2
import psutil

REPO_ROOT = Path(__file__).resolve().parents[2]
INFERENCE_SVC_DIR = REPO_ROOT / "services" / "inference-service"
for p in (str(REPO_ROOT), str(INFERENCE_SVC_DIR)):
    if p not in sys.path:
        sys.path.insert(0, p)

from ml.inference.factory import create_inference_engine
from app.config import Settings
from app.kafka_producer import VisionGuardKafkaProducer
from app.stream_manager import CameraStreamConfig, CameraStreamManager
from app.violation_detector import ViolationDetector


async def run_stream_tier(
    stream_count: int,
    duration_sec: float,
    target_fps: float,
    sample_bytes: bytes,
    engine: Any,
    settings: Settings,
) -> dict[str, Any]:
    mgr = CameraStreamManager(
        engine=engine,
        violation_detector=ViolationDetector(evidence_dir=None),
        kafka_producer=VisionGuardKafkaProducer("localhost:9092", enabled=False),
        settings=settings,
    )
    cam_ids = [f"bench-cam-{i+1}" for i in range(stream_count)]
    for cid in cam_ids:
        mgr.register_stream(
            CameraStreamConfig(
                camera_id=cid, name=cid, source_type="webcam_ws", target_fps=target_fps
            )
        )
        await mgr.start_stream(cid)

    proc = psutil.Process()
    proc.cpu_percent(interval=None)
    cpu_samples: list[float] = []
    mem_samples: list[float] = []

    async def _feed_camera(cid: str) -> None:
        seq = 0
        interval = 1.0 / target_fps
        end_t = time.monotonic() + duration_sec
        while time.monotonic() < end_t:
            t0 = time.monotonic()
            seq += 1
            await mgr.process_ws_frame(cid, sample_bytes, seq)
            elapsed = time.monotonic() - t0
            if elapsed < interval:
                await asyncio.sleep(interval - elapsed)

    async def _sample_sys() -> None:
        end_t = time.monotonic() + duration_sec
        while time.monotonic() < end_t:
            cpu_samples.append(proc.cpu_percent(interval=None))
            mem_samples.append(proc.memory_info().rss / (1024 * 1024))
            await asyncio.sleep(1.0)

    await asyncio.gather(*[_feed_camera(cid) for cid in cam_ids], _sample_sys())
    stats = mgr.get_all_stats()
    await mgr.shutdown()

    total_proc = sum(s["frames_processed"] for s in stats)
    total_dropped = sum(s["dropped_frames"] for s in stats)
    mean_lat = sum(s["mean_latency_ms"] for s in stats) / max(1, len(stats))
    p95_lat = max(s["p95_latency_ms"] for s in stats)
    per_stream_fps = (total_proc / duration_sec) / stream_count

    return {
        "streams": stream_count,
        "duration_sec": duration_sec,
        "target_fps_per_stream": target_fps,
        "achieved_fps_per_stream": round(per_stream_fps, 2),
        "total_frames_processed": total_proc,
        "total_dropped_frames": total_dropped,
        "mean_latency_ms": round(mean_lat, 2),
        "max_p95_latency_ms": round(p95_lat, 2),
        "mean_process_cpu_percent": round(sum(cpu_samples) / max(1, len(cpu_samples)), 1),
        "peak_process_memory_mb": round(max(mem_samples) if mem_samples else 0.0, 2),
    }


def main(argv: Optional[list[str]] = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--duration-sec", type=float, default=10.0)
    parser.add_argument("--target-fps", type=float, default=4.0)
    parser.add_argument("--streams", type=str, default="1,2,4")
    parser.add_argument("--model", type=str, default="ml/models/best.onnx")
    parser.add_argument(
        "--output", type=Path, default=Path("ml/reports/stream_benchmark_report.json")
    )
    args = parser.parse_args(argv)

    sample_img = next(
        Path("data/construction-ppe/construction-ppe/images/val").glob("*.jpg")
    )
    sample_bytes = sample_img.read_bytes()

    engine = create_inference_engine(
        backend="onnx",
        model_path=args.model,
        intra_op_num_threads=6,
        inter_op_num_threads=1,
    )
    # Warm-up
    engine.predict_image(cv2.imread(str(sample_img)))

    settings = Settings(kafka_enabled=False, worker_threads=2)

    stream_tiers = [int(x.strip()) for x in args.streams.split(",") if x.strip()]

    async def _run_all():
        tiers = []
        for n in stream_tiers:
            print(f"Benchmarking {n} simultaneous stream(s) for {args.duration_sec}s...")
            res = await run_stream_tier(
                n, args.duration_sec, args.target_fps, sample_bytes, engine, settings
            )
            tiers.append(res)
            print(json.dumps(res, indent=2))
        return tiers

    results = asyncio.run(_run_all())
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(json.dumps({"tiers": results}, indent=2), encoding="utf-8")
    print(f"Saved stream benchmark report to {args.output}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
