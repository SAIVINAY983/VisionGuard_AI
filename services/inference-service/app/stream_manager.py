"""CameraStreamManager: bounded latest-frame buffers, backpressure, and reconnection."""

from __future__ import annotations

import asyncio
import ipaddress
import logging
import re
import socket
import time
from collections import deque
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass, field
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Callable, Optional
from urllib.parse import urlparse

import cv2
import numpy as np

from ml.inference.base import BasePPEInferenceEngine
from app.config import Settings, settings as default_settings
from app.kafka_producer import VisionGuardKafkaProducer
from app.schemas import (
    BoundingBox,
    DetectionDTO,
    DetectionEventV1,
    SystemEventV1,
    ViolationEventV1,
)
from app.violation_detector import ViolationDetector
from app.tracker import ByteTracker, associate_ppe_to_tracks
from app.zone_detector import RestrictedZoneDetector
from app.rule_engine import SafetyRuleEngine
from app.evidence_buffer import RollingEvidenceManager
from app.forklift_proximity import ForkliftProximityMonitor
from app.camera_health import CameraHealthMonitor
from app.movement_heatmap import MovementHeatmapAggregator

logger = logging.getLogger("visionguard.streams")

VALID_SOURCE_TYPES = frozenset({"webcam_ws", "rtsp", "usb", "simulated_video"})
_CREDENTIAL_RE = re.compile(r"(rtsp|rtsps|http|https)://[^/@\s]+@")


def sanitize_uri(uri: Optional[str]) -> Optional[str]:
    """Redact embedded credentials from camera URIs before logging or returning."""
    if not uri:
        return uri
    return _CREDENTIAL_RE.sub(r"\1://***:***@", uri)


def _is_unsafe_ip(ip_obj: ipaddress.IPv4Address | ipaddress.IPv6Address, allow_private: bool) -> bool:
    if isinstance(ip_obj, ipaddress.IPv6Address) and ip_obj.ipv4_mapped:
        ip_obj = ip_obj.ipv4_mapped
    if (
        ip_obj.is_loopback
        or ip_obj.is_link_local
        or ip_obj.is_unspecified
        or ip_obj.is_multicast
        or ip_obj.is_reserved
    ):
        return True
    if not allow_private and ip_obj.is_private:
        return True
    return False


def validate_source_config(
    source_type: str,
    source_uri: Optional[str],
    allow_private_rtsp: Optional[bool] = None,
) -> None:
    """Validate source_type and prevent SSRF (IPv4/IPv6 + DNS) on network streams."""
    if source_type not in VALID_SOURCE_TYPES:
        raise ValueError(f"Unsupported source_type '{source_type}'")

    if source_type == "rtsp":
        if not source_uri:
            raise ValueError("source_uri is required for rtsp cameras")
        parsed = urlparse(source_uri)
        if parsed.scheme not in {"rtsp", "rtsps"}:
            raise ValueError("RTSP source_uri must use rtsp:// or rtsps:// scheme")
        host = (parsed.hostname or "").strip().lower()
        if not host or host in {
            "169.254.169.254",
            "metadata.google.internal",
            "localhost",
            "127.0.0.1",
            "0.0.0.0",
            "::1",
        }:
            raise ValueError("Blocked unsafe RTSP host")

        allow_priv = (
            default_settings.allow_private_rtsp
            if allow_private_rtsp is None
            else allow_private_rtsp
        )
        try:
            ip_obj = ipaddress.ip_address(host.strip("[]"))
            if _is_unsafe_ip(ip_obj, allow_priv):
                raise ValueError(f"Blocked unsafe RTSP IP address: {ip_obj}")
        except ValueError as exc:
            if "Blocked unsafe" in str(exc):
                raise
            # Hostname: resolve DNS and validate all returned IPv4/IPv6 targets
            try:
                port = parsed.port or 554
                infos = socket.getaddrinfo(host, port, type=socket.SOCK_STREAM)
            except socket.gaierror as dns_exc:
                raise ValueError(f"RTSP host DNS resolution failed: {host}") from dns_exc
            if not infos:
                raise ValueError(f"RTSP host resolved to no addresses: {host}")
            for info in infos:
                addr_str = info[4][0].split("%")[0]
                resolved_ip = ipaddress.ip_address(addr_str)
                if _is_unsafe_ip(resolved_ip, allow_priv):
                    raise ValueError(f"Blocked unsafe resolved RTSP IP: {resolved_ip}")

    elif source_type == "simulated_video":
        if not source_uri:
            raise ValueError("source_uri is required for simulated_video")
        # Must be a relative path inside data/ or sample_videos/ without path traversal
        norm = Path(source_uri)
        if norm.is_absolute() or source_uri.startswith(("/", "\\")) or ".." in norm.parts:
            raise ValueError("simulated_video source_uri must be a safe relative path")


@dataclass
class CameraStreamConfig:
    camera_id: str
    name: str
    source_type: str
    source_uri: Optional[str] = None
    target_fps: float = 4.0
    conf_threshold: float = 0.25
    iou_threshold: float = 0.45


@dataclass
class CameraStreamState:
    config: CameraStreamConfig
    status: str = "IDLE"  # IDLE | RUNNING | RECONNECTING | STOPPED | ERROR
    frames_received: int = 0
    frames_processed: int = 0
    dropped_frames: int = 0
    reconnect_attempts: int = 0
    last_error: Optional[str] = None
    last_heartbeat: Optional[str] = None
    active_tracks: int = 0
    _latest_frame: deque[tuple[int, np.ndarray]] = field(
        default_factory=lambda: deque(maxlen=1)
    )
    _busy: bool = False
    _input_ts: deque[float] = field(default_factory=lambda: deque(maxlen=60))
    _proc_ts: deque[float] = field(default_factory=lambda: deque(maxlen=60))
    _latencies_ms: deque[float] = field(default_factory=lambda: deque(maxlen=200))
    _tracker: ByteTracker = field(default_factory=ByteTracker)
    _task: Optional[asyncio.Task[None]] = None

    def to_stats(self) -> dict[str, Any]:
        now = time.monotonic()
        in_recent = [t for t in self._input_ts if now - t <= 2.0]
        proc_recent = [t for t in self._proc_ts if now - t <= 2.0]
        input_fps = len(in_recent) / 2.0 if in_recent else 0.0
        proc_fps = len(proc_recent) / 2.0 if proc_recent else 0.0

        if self._latencies_ms:
            arr = np.asarray(self._latencies_ms, dtype=np.float64)
            mean_ms = float(np.mean(arr))
            p95_ms = float(np.percentile(arr, 95))
        else:
            mean_ms = 0.0
            p95_ms = 0.0

        return {
            "camera_id": self.config.camera_id,
            "name": self.config.name,
            "source_type": self.config.source_type,
            "source_uri": sanitize_uri(self.config.source_uri),
            "target_fps": self.config.target_fps,
            "status": self.status,
            "frames_received": self.frames_received,
            "frames_processed": self.frames_processed,
            "dropped_frames": self.dropped_frames,
            "queue_depth": len(self._latest_frame),
            "input_fps": round(input_fps, 2),
            "processing_fps": round(proc_fps, 2),
            "mean_latency_ms": round(mean_ms, 2),
            "p95_latency_ms": round(p95_ms, 2),
            "active_tracks": self.active_tracks,
            "reconnect_attempts": self.reconnect_attempts,
            "last_error": self.last_error,
            "last_heartbeat": self.last_heartbeat,
        }


class CameraStreamManager:
    """Manages live webcam, RTSP, USB, and simulated video streams with bounded buffers."""

    def __init__(
        self,
        engine: BasePPEInferenceEngine,
        violation_detector: ViolationDetector,
        kafka_producer: VisionGuardKafkaProducer,
        settings: Settings,
        capture_factory: Optional[Callable[[Any], Any]] = None,
        zone_detector: Optional[RestrictedZoneDetector] = None,
        rule_engine: Optional[SafetyRuleEngine] = None,
        evidence_mgr: Optional[RollingEvidenceManager] = None,
        proximity_monitor: Optional[ForkliftProximityMonitor] = None,
        health_monitor: Optional[CameraHealthMonitor] = None,
        heatmap_agg: Optional[MovementHeatmapAggregator] = None,
    ) -> None:
        self.engine = engine
        self.violation_detector = violation_detector
        self.kafka_producer = kafka_producer
        self.settings = settings
        self._capture_factory = capture_factory or cv2.VideoCapture
        self.zone_detector = zone_detector or RestrictedZoneDetector(settings.evidence_dir)
        self.rule_engine = rule_engine or SafetyRuleEngine()
        self.evidence_mgr = evidence_mgr or RollingEvidenceManager(settings.evidence_dir)
        self.proximity_monitor = proximity_monitor or ForkliftProximityMonitor()
        self.health_monitor = health_monitor or CameraHealthMonitor()
        self.heatmap_agg = heatmap_agg or MovementHeatmapAggregator()
        self._streams: dict[str, CameraStreamState] = {}
        self._executor = ThreadPoolExecutor(
            max_workers=max(1, settings.worker_threads), thread_name_prefix="vg-stream"
        )

    def register_stream(self, cfg: CameraStreamConfig) -> CameraStreamState:
        validate_source_config(cfg.source_type, cfg.source_uri)
        existing = self._streams.get(cfg.camera_id)
        if existing is not None:
            existing.config = cfg
            return existing
        st = CameraStreamState(config=cfg)
        self._streams[cfg.camera_id] = st
        return st

    async def start_stream(self, camera_id: str) -> CameraStreamState:
        st = self._streams.get(camera_id)
        if st is None:
            raise KeyError(f"Camera '{camera_id}' not registered")
        if st._task is not None and not st._task.done():
            return st
        st.status = "RUNNING"
        st.last_error = None
        if st.config.source_type != "webcam_ws":
            st._task = asyncio.create_task(self._pull_loop(st))
        self._emit_system_event("camera.connected", st)
        return st

    async def stop_stream(self, camera_id: str) -> CameraStreamState:
        st = self._streams.get(camera_id)
        if st is None:
            raise KeyError(f"Camera '{camera_id}' not registered")
        if st._task is not None:
            st._task.cancel()
            try:
                await st._task
            except asyncio.CancelledError:
                pass
            st._task = None
        st.status = "STOPPED"
        st._latest_frame.clear()
        self._emit_system_event("camera.disconnected", st)
        return st

    async def restart_stream(self, camera_id: str) -> CameraStreamState:
        await self.stop_stream(camera_id)
        return await self.start_stream(camera_id)

    async def remove_stream(self, camera_id: str) -> None:
        if camera_id in self._streams:
            await self.stop_stream(camera_id)
            del self._streams[camera_id]

    async def shutdown(self) -> None:
        for cid in list(self._streams.keys()):
            await self.stop_stream(cid)
        self._executor.shutdown(wait=False)

    def get_stats(self, camera_id: str) -> dict[str, Any]:
        st = self._streams.get(camera_id)
        if st is None:
            raise KeyError(f"Camera '{camera_id}' not registered")
        return st.to_stats()

    def get_all_stats(self) -> list[dict[str, Any]]:
        return [st.to_stats() for st in self._streams.values()]

    async def process_ws_frame(
        self,
        camera_id: str,
        jpeg_bytes: bytes,
        frame_seq: int,
    ) -> dict[str, Any]:
        """Ingest a binary JPEG frame from browser WebSocket using latest-frame backpressure."""
        if camera_id not in self._streams:
            self.register_stream(
                CameraStreamConfig(
                    camera_id=camera_id,
                    name=camera_id,
                    source_type="webcam_ws",
                    target_fps=self.settings.default_stream_fps,
                )
            )
        st = self._streams[camera_id]
        if st.status != "RUNNING":
            st.status = "RUNNING"
            self._emit_system_event("camera.connected", st)

        if len(jpeg_bytes) > self.settings.max_ws_frame_bytes:
            raise ValueError("Frame exceeds max_ws_frame_bytes limit")

        arr = np.frombuffer(jpeg_bytes, dtype=np.uint8)
        bgr = cv2.imdecode(arr, cv2.IMREAD_COLOR)
        if bgr is None:
            raise ValueError("Invalid JPEG frame bytes")

        now_m = time.monotonic()
        st.frames_received += 1
        st._input_ts.append(now_m)
        st.last_heartbeat = datetime.now(timezone.utc).isoformat()

        # Latest-frame backpressure: if worker is busy, drop previous buffered frame or reject
        if st._busy:
            if len(st._latest_frame) == st._latest_frame.maxlen:
                st.dropped_frames += 1
            st._latest_frame.append((frame_seq, bgr))
            return {
                "camera_id": camera_id,
                "frame_seq": frame_seq,
                "dropped": True,
                "reason": "backpressure",
                "stats": st.to_stats(),
            }

        return await self._run_inference_on_frame(st, bgr, frame_seq)

    async def _run_inference_on_frame(
        self, st: CameraStreamState, bgr: np.ndarray, frame_seq: int
    ) -> dict[str, Any]:
        st._busy = True
        self.evidence_mgr.push_frame(st.config.camera_id, bgr)
        loop = asyncio.get_running_loop()
        try:
            res = await loop.run_in_executor(
                self._executor,
                lambda: self.engine.predict_image(
                    bgr,
                    conf_threshold=st.config.conf_threshold,
                    iou_threshold=st.config.iou_threshold,
                ),
            )
        finally:
            st._busy = False

        now_m = time.monotonic()
        st.frames_processed += 1
        st._proc_ts.append(now_m)
        st._latencies_ms.append(res.total_ms)
        st.last_heartbeat = datetime.now(timezone.utc).isoformat()

        # Per-camera ByteTrack update on Person detections + PPE association
        person_dets = [d for d in res.detections if d.class_name == "Person"]
        active_tracks = st._tracker.update(person_dets)
        st.active_tracks = len(active_tracks)
        ppe_assoc = associate_ppe_to_tracks(active_tracks, res.detections)

        det_track_ids: list[Optional[int]] = []
        det_dtos: list[DetectionDTO] = []
        for idx, d in enumerate(res.detections):
            tid: Optional[int] = None
            if d.class_name == "Person":
                # Match Person detection to active track by exact bbox
                for tr in active_tracks:
                    if tr.bbox_xyxy == d.bbox_xyxy:
                        tid = tr.track_id
                        break
            else:
                tid = ppe_assoc.get(idx)
            det_track_ids.append(tid)
            det_dtos.append(
                DetectionDTO(
                    class_id=d.class_id,
                    class_name=d.class_name,
                    confidence=round(d.confidence, 4),
                    bbox=BoundingBox(
                        x1=round(d.bbox_xyxy[0], 2),
                        y1=round(d.bbox_xyxy[1], 2),
                        x2=round(d.bbox_xyxy[2], 2),
                        y2=round(d.bbox_xyxy[3], 2),
                    ),
                    track_id=tid,
                )
            )

        alerts = self.violation_detector.evaluate_frame(
            source_id=st.config.camera_id,
            detections=res.detections,
            frame_index=frame_seq,
            frame_bgr=bgr,
            is_single_image=False,
            track_ids=det_track_ids,
        )

        # Publish structured events (never raw frames) to Kafka
        self.kafka_producer.publish(
            self.settings.kafka_topic_detections,
            st.config.camera_id,
            DetectionEventV1(
                source_id=st.config.camera_id,
                frame_index=frame_seq,
                backend=self.engine.backend_name,
                inference_ms=round(res.inference_ms, 3),
                total_ms=round(res.total_ms, 3),
                detection_count=len(det_dtos),
                detections=det_dtos,
            ),
        )
        viol_payloads = []
        for a in alerts:
            clip_p = self.evidence_mgr.save_clip(
                st.config.camera_id, a.event_id, fps=st.config.target_fps
            )
            v_evt = ViolationEventV1(
                event_id=a.event_id,
                timestamp=a.timestamp,
                source_id=a.source_id,
                job_id=a.job_id,
                violation_class=a.violation_class,
                confidence=round(a.confidence, 4),
                bbox=BoundingBox(
                    x1=round(a.bbox_xyxy[0], 2),
                    y1=round(a.bbox_xyxy[1], 2),
                    x2=round(a.bbox_xyxy[2], 2),
                    y2=round(a.bbox_xyxy[3], 2),
                ),
                frame_index=a.frame_index,
                track_id=a.track_id,
                evidence_image_path=a.evidence_image_path,
                clip_path=clip_p,
            )
            self.kafka_producer.publish(
                self.settings.kafka_topic_violations, a.source_id, v_evt
            )
            viol_payloads.append(v_evt.model_dump())

        # Forklift proximity & movement heatmap & camera health
        self.heatmap_agg.record(st.config.camera_id, active_tracks, res.image_shape)
        for prox in self.proximity_monitor.evaluate(
            st.config.camera_id, active_tracks, res.detections
        ):
            p_evt = ViolationEventV1(
                event_id=prox.event_id,
                timestamp=prox.timestamp,
                source_id=prox.camera_id,
                violation_class="proximity_risk",
                confidence=1.0,
                bbox=BoundingBox(
                    x1=round(prox.person_bbox[0], 2),
                    y1=round(prox.person_bbox[1], 2),
                    x2=round(prox.person_bbox[2], 2),
                    y2=round(prox.person_bbox[3], 2),
                ),
                frame_index=frame_seq,
                track_id=prox.person_track_id,
                severity="HIGH",
            )
            self.kafka_producer.publish(
                self.settings.kafka_topic_violations, prox.camera_id, p_evt
            )
            viol_payloads.append(p_evt.model_dump())

        for issue in self.health_monitor.evaluate_frame(
            st.config.camera_id, bgr, res.total_ms
        ):
            self.kafka_producer.publish(
                self.settings.kafka_topic_system_events,
                issue.camera_id,
                SystemEventV1(
                    event_type="camera.health",
                    service=self.settings.service_name,
                    status=issue.health_status,
                    details={
                        "camera_id": issue.camera_id,
                        "issue_type": issue.issue_type,
                        **issue.details,
                    },
                ),
            )

        # Restricted zone evaluation
        rule_cfg = self.rule_engine.get_rule(st.config.camera_id)
        zone_events_out = []
        if rule_cfg.restricted_zone_enabled:
            z_events = self.zone_detector.evaluate(
                camera_id=st.config.camera_id,
                tracks=active_tracks,
                image_shape=res.image_shape,
                frame_bgr=bgr,
            )
            for ze in z_events:
                if ze.event_type in {"zone.entered", "zone.occupied"}:
                    zv_evt = ViolationEventV1(
                        event_id=ze.event_id,
                        timestamp=ze.timestamp,
                        source_id=ze.camera_id,
                        violation_class="restricted_zone",
                        confidence=1.0,
                        bbox=BoundingBox(x1=0.0, y1=0.0, x2=0.0, y2=0.0),
                        frame_index=frame_seq,
                        track_id=ze.track_id,
                        zone_id=ze.zone_id,
                        severity=rule_cfg.severity,  # type: ignore[arg-type]
                        evidence_image_path=ze.evidence_image_path,
                    )
                    self.kafka_producer.publish(
                        self.settings.kafka_topic_violations, ze.camera_id, zv_evt
                    )
                    viol_payloads.append(zv_evt.model_dump())
                else:
                    self.kafka_producer.publish(
                        self.settings.kafka_topic_system_events,
                        ze.camera_id,
                        SystemEventV1(
                            event_type="zone.exited",
                            service=self.settings.service_name,
                            status="INFO",
                            details={
                                "camera_id": ze.camera_id,
                                "zone_id": ze.zone_id,
                                "track_id": ze.track_id,
                                "duration_sec": ze.duration_sec,
                            },
                        ),
                    )
                zone_events_out.append(
                    {
                        "event_id": ze.event_id,
                        "event_type": ze.event_type,
                        "zone_id": ze.zone_id,
                        "track_id": ze.track_id,
                        "duration_sec": ze.duration_sec,
                    }
                )

        return {
            "camera_id": st.config.camera_id,
            "frame_seq": frame_seq,
            "dropped": False,
            "image_shape": list(res.image_shape),
            "inference_ms": round(res.inference_ms, 2),
            "total_ms": round(res.total_ms, 2),
            "detections": [d.model_dump() for d in det_dtos],
            "violations": viol_payloads,
            "zone_events": zone_events_out,
            "stats": st.to_stats(),
        }

    async def _pull_loop(self, st: CameraStreamState) -> None:
        """Pull frames from RTSP / USB / simulated_video with exponential backoff."""
        backoff = 1.0
        max_backoff = 30.0
        seq = 0
        was_reconnecting = False

        while True:
            source: Any = st.config.source_uri
            if st.config.source_type == "usb":
                source = int(st.config.source_uri or "0")

            cap = self._capture_factory(source)
            if not cap or not cap.isOpened():
                if cap:
                    cap.release()
                st.status = "RECONNECTING"
                st.reconnect_attempts += 1
                st.last_error = f"Failed to open {st.config.source_type} stream"
                was_reconnecting = True
                self._emit_system_event("camera.disconnected", st)
                await asyncio.sleep(backoff)
                backoff = min(max_backoff, backoff * 2.0)
                continue

            if was_reconnecting:
                self._emit_system_event("camera.recovered", st)
                was_reconnecting = False
            st.status = "RUNNING"
            st.last_error = None
            backoff = 1.0

            interval = 1.0 / max(0.5, st.config.target_fps)
            try:
                while True:
                    t0 = time.monotonic()
                    ok, frame = cap.read()
                    if not ok or frame is None:
                        if st.config.source_type == "simulated_video":
                            cap.set(cv2.CAP_PROP_POS_FRAMES, 0)
                            ok, frame = cap.read()
                        if not ok or frame is None:
                            break
                    seq += 1
                    st.frames_received += 1
                    st._input_ts.append(time.monotonic())
                    await self._run_inference_on_frame(st, frame, seq)
                    elapsed = time.monotonic() - t0
                    if elapsed < interval:
                        await asyncio.sleep(interval - elapsed)
            except asyncio.CancelledError:
                raise
            finally:
                cap.release()

            st.status = "RECONNECTING"
            st.reconnect_attempts += 1
            was_reconnecting = True
            self._emit_system_event("camera.disconnected", st)
            await asyncio.sleep(backoff)
            backoff = min(max_backoff, backoff * 2.0)

    def _emit_system_event(self, event_type: str, st: CameraStreamState) -> None:
        self.kafka_producer.publish(
            self.settings.kafka_topic_system_events,
            st.config.camera_id,
            SystemEventV1(
                event_type=event_type,
                service=self.settings.service_name,
                status=st.status,
                details={
                    "camera_id": st.config.camera_id,
                    "source_type": st.config.source_type,
                    "reconnect_attempts": st.reconnect_attempts,
                },
            ),
        )
