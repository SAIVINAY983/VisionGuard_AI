"""Runtime telemetry collector for CPU, memory, uptime, and stream metrics."""

from __future__ import annotations

import os
import time
from typing import Any

import psutil


class TelemetryCollector:
    """Collects genuine host/process CPU, RAM, and service uptime metrics."""

    def __init__(self) -> None:
        self._start_time = time.monotonic()
        self._process = psutil.Process(os.getpid())
        # Prime cpu_percent
        psutil.cpu_percent(interval=None)
        self._process.cpu_percent(interval=None)

    def snapshot(
        self,
        stream_stats: list[dict[str, Any]],
        kafka_published: int,
        kafka_failed: int,
    ) -> dict[str, Any]:
        vm = psutil.virtual_memory()
        proc_mem_mb = self._process.memory_info().rss / (1024 * 1024)
        active_streams = [s for s in stream_stats if s.get("status") == "RUNNING"]
        total_tracks = sum(int(s.get("active_tracks", 0)) for s in active_streams)
        total_dropped = sum(int(s.get("dropped_frames", 0)) for s in stream_stats)
        total_queue = sum(int(s.get("queue_depth", 0)) for s in stream_stats)

        return {
            "uptime_seconds": round(time.monotonic() - self._start_time, 1),
            "system_cpu_percent": round(psutil.cpu_percent(interval=None), 1),
            "process_cpu_percent": round(self._process.cpu_percent(interval=None), 1),
            "process_memory_mb": round(proc_mem_mb, 2),
            "system_memory_used_percent": round(vm.percent, 1),
            "active_camera_count": len(active_streams),
            "registered_camera_count": len(stream_stats),
            "total_active_tracks": total_tracks,
            "total_dropped_frames": total_dropped,
            "total_queue_depth": total_queue,
            "kafka_published": kafka_published,
            "kafka_failed": kafka_failed,
            "streams": stream_stats,
        }
