"""FastAPI inference microservice for VisionGuard AI."""

from __future__ import annotations

import asyncio
import base64
import hashlib
import hmac
import json
import logging
import sys
import tempfile
import time
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Optional
from uuid import uuid4

import cv2
import numpy as np
from fastapi import Depends, FastAPI, File, Form, Header, HTTPException, Query, UploadFile, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, RedirectResponse
from pydantic import BaseModel, Field

# Ensure repo root and service dir are importable
SERVICE_DIR = Path(__file__).resolve().parents[1]
REPO_ROOT = Path(__file__).resolve().parents[3]
for p in (str(REPO_ROOT), str(SERVICE_DIR)):
    if p not in sys.path:
        sys.path.insert(0, p)

from ml.inference.base import BasePPEInferenceEngine
from app.config import settings
from app.job_manager import InferenceMetricsTracker, VideoJobManager
from app.kafka_producer import VisionGuardKafkaProducer
from app.model_manager import ModelBusyError, ModelManager
from app.schemas import (
    BoundingBox,
    DetectionDTO,
    DetectionEventV1,
    ImagePredictionResponse,
    JobStatusResponse,
    SystemEventV1,
    VideoJobAcceptedResponse,
    ViolationEventV1,
    ViolationRecordDTO,
)
from app.violation_detector import ViolationDetector
from app.storage import EvidenceStorageBackend, create_evidence_storage
from app.stream_manager import CameraStreamConfig, CameraStreamManager
from app.zone_detector import RestrictedZoneConfig, RestrictedZoneDetector
from app.rule_engine import SafetyRuleConfig, SafetyRuleEngine
from app.telemetry import TelemetryCollector

logging.basicConfig(
    level=getattr(logging, settings.log_level.upper(), logging.INFO),
    format='{"time":"%(asctime)s","level":"%(levelname)s","logger":"%(name)s","msg":%(message)s}',
)
logger = logging.getLogger("visionguard.api")

ALLOWED_IMAGE_EXTS = {".jpg", ".jpeg", ".png", ".bmp", ".webp"}
ALLOWED_VIDEO_EXTS = {".mp4", ".avi", ".mov", ".mkv"}


class _AppState:
    engine: Optional[BasePPEInferenceEngine] = None
    model_manager: Optional[ModelManager] = None
    violation_detector: Optional[ViolationDetector] = None
    evidence_storage: Optional[EvidenceStorageBackend] = None
    kafka_producer: Optional[VisionGuardKafkaProducer] = None
    job_manager: Optional[VideoJobManager] = None
    stream_manager: Optional[CameraStreamManager] = None
    zone_detector: Optional[RestrictedZoneDetector] = None
    rule_engine: Optional[SafetyRuleEngine] = None
    telemetry: Optional[TelemetryCollector] = None
    active_ws_connections: int = 0
    metrics: InferenceMetricsTracker = InferenceMetricsTracker()
    ready: bool = False


state = _AppState()


@asynccontextmanager
async def lifespan(_app: FastAPI):
    logger.info(json.dumps("Initializing VisionGuard inference service"))
    state.model_manager = ModelManager(settings)
    state.engine = state.model_manager.initialize_sync()

    state.evidence_storage = create_evidence_storage(settings)
    state.violation_detector = ViolationDetector(
        confidence_threshold=settings.violation_confidence_threshold,
        temporal_confirm_frames=settings.temporal_confirm_frames,
        cooldown_seconds=settings.dedup_cooldown_seconds,
        dedup_iou_threshold=settings.dedup_iou_threshold,
        evidence_dir=settings.evidence_dir,
        storage=state.evidence_storage,
    )
    state.kafka_producer = VisionGuardKafkaProducer(
        brokers=settings.kafka_brokers,
        enabled=settings.kafka_enabled,
        retries=settings.kafka_retries,
        dead_letter_topic=settings.kafka_topic_dead_letter,
        security_protocol=settings.kafka_security_protocol,
        sasl_mechanism=settings.kafka_sasl_mechanism,
        sasl_username=settings.kafka_sasl_username,
        sasl_password=settings.kafka_sasl_password,
        ssl_ca_location=settings.kafka_ssl_ca_location,
        ssl_certificate_location=settings.kafka_ssl_certificate_location,
        ssl_key_location=settings.kafka_ssl_key_location,
    )
    state.job_manager = VideoJobManager(
        engine=state.engine,
        violation_detector=state.violation_detector,
        kafka_producer=state.kafka_producer,
        settings=settings,
        metrics=state.metrics,
    )
    await state.job_manager.start()
    state.zone_detector = RestrictedZoneDetector(settings.evidence_dir)
    state.rule_engine = SafetyRuleEngine()
    state.telemetry = TelemetryCollector()
    state.stream_manager = CameraStreamManager(
        engine=state.engine,
        violation_detector=state.violation_detector,
        kafka_producer=state.kafka_producer,
        settings=settings,
        zone_detector=state.zone_detector,
        rule_engine=state.rule_engine,
    )
    state.ready = True

    state.kafka_producer.publish(
        settings.kafka_topic_system_events,
        settings.service_name,
        SystemEventV1(
            event_type="service.started",
            service=settings.service_name,
            status="READY",
            details={"backend": state.engine.backend_name},
        ),
    )

    try:
        yield
    finally:
        state.ready = False
        if state.stream_manager is not None:
            await state.stream_manager.shutdown()
        if state.job_manager is not None:
            await state.job_manager.stop()
        if state.kafka_producer is not None:
            state.kafka_producer.flush_and_close()
        logger.info(json.dumps("VisionGuard inference service shut down cleanly"))


app = FastAPI(
    title="VisionGuard AI Inference Service",
    version=settings.service_version,
    lifespan=lifespan,
)

_raw_cors = (settings.cors_origin or "*").strip()
_cors_origins = ["*"] if _raw_cors == "*" else [o.strip() for o in _raw_cors.split(",") if o.strip()]
app.add_middleware(
    CORSMiddleware,
    allow_origins=_cors_origins,
    allow_credentials=(_cors_origins != ["*"]),
    allow_methods=["*"],
    allow_headers=["*"],
)


def _require_ready() -> None:
    if not state.ready or state.engine is None or state.violation_detector is None:
        raise HTTPException(status_code=503, detail="Inference engine is not ready")


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok", "service": settings.service_name}


@app.get("/ready")
def ready() -> dict[str, object]:
    if not state.ready or state.engine is None:
        raise HTTPException(status_code=503, detail="Model not loaded")
    return {
        "ready": True,
        "backend": state.engine.backend_name,
        "active_model": state.model_manager.active_model_id if state.model_manager else None,
    }


@app.get("/model/info")
def model_info() -> dict[str, object]:
    _require_ready()
    assert state.engine is not None
    info = state.engine.model_info()
    if state.model_manager is not None:
        prof = state.model_manager.list_profiles()
        info["active_model"] = prof["active_model"]
        info["active_profile"] = prof["active_profile"]
        info["previous_model"] = prof["previous_model"]
        info["loaded_at"] = prof["loaded_at"]
        info["last_warmup_ms"] = prof["last_warmup_ms"]
    return info


@app.get("/model/profiles")
def model_profiles() -> dict[str, object]:
    _require_ready()
    assert state.model_manager is not None
    return state.model_manager.list_profiles()


class ModelSwitchRequest(BaseModel):
    profile_or_model: str = Field(..., min_length=1, max_length=64)


def _verify_hs256_jwt(token: str, secret: str) -> dict[str, object]:
    try:
        header_b64, payload_b64, sig_b64 = token.split(".")
        signing_input = f"{header_b64}.{payload_b64}".encode("utf-8")
        expected_sig = hmac.new(secret.encode("utf-8"), signing_input, hashlib.sha256).digest()
        expected_b64 = base64.urlsafe_b64encode(expected_sig).rstrip(b"=").decode("ascii")
        if not hmac.compare_digest(sig_b64, expected_b64):
            raise ValueError("Invalid signature")
        padded = payload_b64 + "=" * (-len(payload_b64) % 4)
        payload = json.loads(base64.urlsafe_b64decode(padded).decode("utf-8"))
        if "exp" in payload and time.time() > float(payload["exp"]):
            raise ValueError("Token expired")
        return payload
    except Exception as exc:
        raise HTTPException(status_code=401, detail="Invalid or expired token") from exc


def require_admin_jwt(authorization: Optional[str] = Header(None)) -> None:
    if not settings.model_auth_required:
        return
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Admin Bearer token required")
    payload = _verify_hs256_jwt(authorization[7:].strip(), settings.jwt_secret)
    if payload.get("role") != "ADMIN":
        raise HTTPException(status_code=403, detail="Requires ADMIN role")


@app.post("/model/switch")
async def switch_model(
    req: ModelSwitchRequest,
    _auth: None = Depends(require_admin_jwt),
) -> dict[str, object]:
    _require_ready()
    assert state.model_manager is not None
    try:
        return await state.model_manager.switch_model(req.profile_or_model, state)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    except FileNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc))
    except ModelBusyError as exc:
        raise HTTPException(status_code=409, detail=str(exc))


@app.post("/model/rollback")
async def rollback_model(_auth: None = Depends(require_admin_jwt)) -> dict[str, object]:
    _require_ready()
    assert state.model_manager is not None
    try:
        return await state.model_manager.rollback(state)
    except FileNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc))
    except ModelBusyError as exc:
        raise HTTPException(status_code=409, detail=str(exc))


@app.get("/metrics")
def metrics() -> dict[str, object]:
    q_depth = state.job_manager.queue.qsize() if state.job_manager else 0
    snap = state.metrics.snapshot(q_depth, settings.max_queue_size)
    if state.kafka_producer:
        snap["kafka_published"] = state.kafka_producer.published_count
        snap["kafka_failed"] = state.kafka_producer.failed_count
    return snap


@app.post("/predict/image", response_model=ImagePredictionResponse)
async def predict_image(
    file: UploadFile = File(...),
    source_id: str = Form("camera-upload"),
    conf_threshold: Optional[float] = Query(None, ge=0.05, le=0.95),
    iou_threshold: Optional[float] = Query(None, ge=0.1, le=0.95),
    include_annotated: bool = Query(False),
) -> ImagePredictionResponse:
    _require_ready()
    assert state.engine is not None and state.violation_detector is not None

    ext = Path(file.filename or "upload.jpg").suffix.lower()
    if ext not in ALLOWED_IMAGE_EXTS:
        raise HTTPException(status_code=400, detail=f"Unsupported image type: {ext}")

    raw_bytes = await file.read()
    max_bytes = settings.max_upload_mb * 1024 * 1024
    if len(raw_bytes) > max_bytes:
        raise HTTPException(status_code=413, detail="Uploaded image exceeds size limit")

    arr = np.frombuffer(raw_bytes, dtype=np.uint8)
    bgr = cv2.imdecode(arr, cv2.IMREAD_COLOR)
    if bgr is None:
        raise HTTPException(status_code=400, detail="Invalid or corrupt image file")

    job_id = str(uuid4())
    loop = asyncio.get_running_loop()
    res = await loop.run_in_executor(
        None,
        lambda: state.engine.predict_image(
            bgr, conf_threshold=conf_threshold, iou_threshold=iou_threshold
        ),
    )

    det_dtos = [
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
        )
        for d in res.detections
    ]

    alerts = state.violation_detector.evaluate_frame(
        source_id=source_id,
        detections=res.detections,
        frame_index=0,
        job_id=job_id,
        frame_bgr=bgr,
        is_single_image=True,
    )
    viol_dtos = [
        ViolationRecordDTO(
            event_id=a.event_id,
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
            evidence_image_path=a.evidence_image_path,
            timestamp=a.timestamp,
        )
        for a in alerts
    ]

    if state.kafka_producer is not None:
        state.kafka_producer.publish(
            settings.kafka_topic_detections,
            source_id,
            DetectionEventV1(
                source_id=source_id,
                job_id=job_id,
                frame_index=0,
                backend=state.engine.backend_name,
                inference_ms=round(res.inference_ms, 3),
                total_ms=round(res.total_ms, 3),
                detection_count=len(det_dtos),
                detections=det_dtos,
            ),
        )
        for v in viol_dtos:
            state.kafka_producer.publish(
                settings.kafka_topic_violations,
                v.source_id,
                ViolationEventV1(
                    event_id=v.event_id,
                    timestamp=v.timestamp,
                    source_id=v.source_id,
                    job_id=v.job_id,
                    violation_class=v.violation_class,
                    confidence=v.confidence,
                    bbox=v.bbox,
                    frame_index=v.frame_index,
                    evidence_image_path=v.evidence_image_path,
                ),
            )

    state.metrics.record(res.total_ms, len(det_dtos), len(viol_dtos), is_video=False)

    annotated_b64: Optional[str] = None
    if include_annotated:
        annotated = state.engine.draw_detections(bgr, res.detections)
        ok, buf = cv2.imencode(".jpg", annotated)
        if ok:
            annotated_b64 = base64.b64encode(buf.tobytes()).decode("ascii")

    return ImagePredictionResponse(
        job_id=job_id,
        source_id=source_id,
        backend=state.engine.backend_name,
        image_shape=res.image_shape,
        preprocess_ms=round(res.preprocess_ms, 3),
        inference_ms=round(res.inference_ms, 3),
        postprocess_ms=round(res.postprocess_ms, 3),
        total_ms=round(res.total_ms, 3),
        detections=det_dtos,
        violations_triggered=viol_dtos,
        annotated_image_base64=annotated_b64,
    )


@app.post("/predict/video", response_model=VideoJobAcceptedResponse, status_code=202)
async def predict_video(
    file: UploadFile = File(...),
    source_id: str = Form("video-upload"),
    frame_stride: Optional[int] = Query(None, ge=1, le=60),
    conf_threshold: Optional[float] = Query(None, ge=0.05, le=0.95),
    iou_threshold: Optional[float] = Query(None, ge=0.1, le=0.95),
) -> VideoJobAcceptedResponse:
    _require_ready()
    assert state.job_manager is not None

    ext = Path(file.filename or "upload.mp4").suffix.lower()
    if ext not in ALLOWED_VIDEO_EXTS:
        raise HTTPException(status_code=400, detail=f"Unsupported video type: {ext}")

    raw_bytes = await file.read()
    max_bytes = settings.max_upload_mb * 1024 * 1024
    if len(raw_bytes) > max_bytes:
        raise HTTPException(status_code=413, detail="Uploaded video exceeds size limit")

    tmp_file = tempfile.NamedTemporaryFile(delete=False, suffix=ext, prefix="vg_vid_")
    tmp_path = Path(tmp_file.name)
    try:
        tmp_file.write(raw_bytes)
        tmp_file.close()
        rec = state.job_manager.submit_job(
            source_id=source_id,
            video_path=tmp_path,
            frame_stride=frame_stride or settings.video_frame_stride,
            conf_threshold=conf_threshold or settings.confidence_threshold,
            iou_threshold=iou_threshold or settings.iou_threshold,
        )
    except asyncio.QueueFull:
        tmp_path.unlink(missing_ok=True)
        raise HTTPException(
            status_code=429, detail="Video processing queue is full; try again later"
        )
    except Exception:
        tmp_path.unlink(missing_ok=True)
        raise

    return VideoJobAcceptedResponse(
        job_id=rec.job_id,
        source_id=rec.source_id,
        frame_stride=rec.frame_stride,
        queue_depth=state.job_manager.queue.qsize(),
    )


@app.get("/jobs/{job_id}", response_model=JobStatusResponse)
def get_job_status(job_id: str) -> JobStatusResponse:
    _require_ready()
    assert state.job_manager is not None
    rec = state.job_manager.jobs.get(job_id)
    if rec is None:
        raise HTTPException(status_code=404, detail=f"Job '{job_id}' not found")
    return rec.to_response()


def require_evidence_auth(
    authorization: Optional[str] = Header(None),
    token: Optional[str] = Query(None),
) -> dict[str, object]:
    if not settings.evidence_auth_required:
        return {}
    raw_token = ""
    if authorization and authorization.startswith("Bearer "):
        raw_token = authorization[7:].strip()
    elif token:
        raw_token = token.strip()
    if not raw_token:
        raise HTTPException(status_code=401, detail="Evidence access requires authentication")
    return _verify_hs256_jwt(raw_token, settings.jwt_secret)


def require_cleanup_auth(
    authorization: Optional[str] = Header(None),
) -> None:
    if not settings.evidence_auth_required:
        return
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Evidence cleanup requires authentication")
    payload = _verify_hs256_jwt(authorization[7:].strip(), settings.jwt_secret)
    if payload.get("role") not in {"ADMIN", "SAFETY_OFFICER"}:
        raise HTTPException(status_code=403, detail="Requires ADMIN or SAFETY_OFFICER role")


@app.get("/evidence/{filename}")
def get_evidence_image(filename: str, _auth: None = Depends(require_evidence_auth)):
    safe_name = Path(filename).name
    if not safe_name or safe_name != filename or ".." in filename:
        raise HTTPException(status_code=400, detail="Invalid evidence filename")
    if state.evidence_storage is not None and state.evidence_storage.backend_name != "local":
        try:
            signed_url = state.evidence_storage.get_signed_url(
                f"snapshots/{safe_name}",
                ttl_seconds=settings.evidence_signed_url_ttl_seconds,
            )
            if signed_url:
                return RedirectResponse(url=signed_url, status_code=307)
        except Exception:
            pass
    base = Path(settings.evidence_dir).resolve()
    target = (base / safe_name).resolve()
    if not target.is_relative_to(base) or not target.exists() or not target.is_file():
        raise HTTPException(status_code=404, detail="Evidence image not found")
    return FileResponse(target, media_type="image/jpeg")


@app.get("/evidence/clips/{filename}")
def get_evidence_clip(filename: str, _auth: None = Depends(require_evidence_auth)):
    safe_name = Path(filename).name
    if not safe_name or safe_name != filename or ".." in filename:
        raise HTTPException(status_code=400, detail="Invalid evidence filename")
    if state.evidence_storage is not None and state.evidence_storage.backend_name != "local":
        try:
            signed_url = state.evidence_storage.get_signed_url(
                f"clips/{safe_name}",
                ttl_seconds=settings.evidence_signed_url_ttl_seconds,
            )
            if signed_url:
                return RedirectResponse(url=signed_url, status_code=307)
        except Exception:
            pass
    base = (Path(settings.evidence_dir) / "clips").resolve()
    target = (base / safe_name).resolve()
    if not target.is_relative_to(base) or not target.exists() or not target.is_file():
        raise HTTPException(status_code=404, detail="Evidence clip not found")
    return FileResponse(target, media_type="video/mp4")


@app.get("/heatmaps/{camera_id}")
def get_camera_heatmap(camera_id: str) -> dict[str, object]:
    _require_ready()
    assert state.stream_manager is not None
    return state.stream_manager.heatmap_agg.get_snapshot(camera_id)


@app.post("/evidence/cleanup")
def run_evidence_cleanup(_auth: None = Depends(require_cleanup_auth)) -> dict[str, int]:
    _require_ready()
    assert state.stream_manager is not None
    removed = state.stream_manager.evidence_mgr.enforce_retention()
    return {"removed_files": removed}


# --- Live Camera Streams & Binary WebSocket Frame Ingestion ---

class StreamRegisterRequest(BaseModel):
    camera_id: str = Field(..., min_length=1, max_length=64)
    name: str = Field(..., min_length=1, max_length=128)
    source_type: str = Field(..., pattern="^(webcam_ws|rtsp|usb|simulated_video)$")
    source_uri: Optional[str] = None
    target_fps: float = Field(4.0, ge=0.5, le=15.0)
    conf_threshold: float = Field(0.25, ge=0.05, le=0.95)
    iou_threshold: float = Field(0.45, ge=0.1, le=0.95)


@app.get("/streams")
def list_streams() -> dict[str, object]:
    _require_ready()
    assert state.stream_manager is not None
    return {"streams": state.stream_manager.get_all_stats()}


@app.post("/streams")
def register_stream(req: StreamRegisterRequest) -> dict[str, object]:
    _require_ready()
    assert state.stream_manager is not None
    try:
        st = state.stream_manager.register_stream(
            CameraStreamConfig(
                camera_id=req.camera_id,
                name=req.name,
                source_type=req.source_type,
                source_uri=req.source_uri,
                target_fps=req.target_fps,
                conf_threshold=req.conf_threshold,
                iou_threshold=req.iou_threshold,
            )
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    return st.to_stats()


@app.post("/streams/{camera_id}/start")
async def start_stream(camera_id: str) -> dict[str, object]:
    _require_ready()
    assert state.stream_manager is not None
    try:
        st = await state.stream_manager.start_stream(camera_id)
        return st.to_stats()
    except KeyError as exc:
        raise HTTPException(status_code=404, detail=str(exc))


@app.post("/streams/{camera_id}/stop")
async def stop_stream(camera_id: str) -> dict[str, object]:
    _require_ready()
    assert state.stream_manager is not None
    try:
        st = await state.stream_manager.stop_stream(camera_id)
        return st.to_stats()
    except KeyError as exc:
        raise HTTPException(status_code=404, detail=str(exc))


@app.post("/streams/{camera_id}/restart")
async def restart_stream(camera_id: str) -> dict[str, object]:
    _require_ready()
    assert state.stream_manager is not None
    try:
        st = await state.stream_manager.restart_stream(camera_id)
        return st.to_stats()
    except KeyError as exc:
        raise HTTPException(status_code=404, detail=str(exc))


@app.get("/streams/{camera_id}/stats")
def get_stream_stats(camera_id: str) -> dict[str, object]:
    _require_ready()
    assert state.stream_manager is not None
    try:
        return state.stream_manager.get_stats(camera_id)
    except KeyError as exc:
        raise HTTPException(status_code=404, detail=str(exc))


@app.delete("/streams/{camera_id}")
async def delete_stream(camera_id: str) -> dict[str, str]:
    _require_ready()
    assert state.stream_manager is not None
    await state.stream_manager.remove_stream(camera_id)
    return {"deleted": camera_id}


class ZoneSyncItem(BaseModel):
    zone_id: str
    name: str
    polygon: list[tuple[float, float]]
    enabled: bool = True
    cooldown_seconds: float = 30.0


@app.put("/zones/{camera_id}")
def sync_camera_zones(camera_id: str, zones: list[ZoneSyncItem]) -> dict[str, object]:
    _require_ready()
    assert state.zone_detector is not None
    state.zone_detector.set_zones(
        camera_id,
        [
            RestrictedZoneConfig(
                zone_id=z.zone_id,
                camera_id=camera_id,
                name=z.name,
                polygon=z.polygon,
                enabled=z.enabled,
                cooldown_seconds=z.cooldown_seconds,
            )
            for z in zones
        ],
    )
    return {"camera_id": camera_id, "zones_active": len([z for z in zones if z.enabled])}


class RuleSyncRequest(BaseModel):
    rule_id: str = "default"
    helmet_required: bool = True
    vest_required: bool = True
    restricted_zone_enabled: bool = True
    max_occupancy: Optional[int] = None
    persistent_duration_sec: float = 0.5
    confidence_threshold: float = 0.35
    cooldown_seconds: float = 30.0
    severity: str = "HIGH"


@app.put("/rules/{camera_id}")
def sync_camera_rule(camera_id: str, rule: RuleSyncRequest) -> dict[str, object]:
    _require_ready()
    assert state.rule_engine is not None
    state.rule_engine.set_rule(
        camera_id,
        SafetyRuleConfig(
            rule_id=rule.rule_id,
            camera_id=camera_id,
            helmet_required=rule.helmet_required,
            vest_required=rule.vest_required,
            restricted_zone_enabled=rule.restricted_zone_enabled,
            max_occupancy=rule.max_occupancy,
            persistent_duration_sec=rule.persistent_duration_sec,
            confidence_threshold=rule.confidence_threshold,
            cooldown_seconds=rule.cooldown_seconds,
            severity=rule.severity,
        ),
    )
    return {"camera_id": camera_id, "rule_id": rule.rule_id}


@app.get("/telemetry")
def get_telemetry() -> dict[str, object]:
    _require_ready()
    assert state.telemetry is not None and state.stream_manager is not None
    return state.telemetry.snapshot(
        stream_stats=state.stream_manager.get_all_stats(),
        kafka_published=state.kafka_producer.published_count if state.kafka_producer else 0,
        kafka_failed=state.kafka_producer.failed_count if state.kafka_producer else 0,
    )


@app.websocket("/ws/stream/{camera_id}")
async def ws_camera_stream(websocket: WebSocket, camera_id: str) -> None:
    if not state.ready or state.stream_manager is None:
        await websocket.close(code=1013, reason="Inference engine not ready")
        return
    if state.active_ws_connections >= settings.max_ws_connections:
        await websocket.close(code=1013, reason="WebSocket connection limit reached")
        return

    await websocket.accept()
    state.active_ws_connections += 1
    frame_seq = 0
    try:
        while True:
            jpeg_bytes = await websocket.receive_bytes()
            frame_seq += 1
            try:
                payload = await state.stream_manager.process_ws_frame(
                    camera_id=camera_id, jpeg_bytes=jpeg_bytes, frame_seq=frame_seq
                )
            except ValueError as exc:
                await websocket.send_json({"error": str(exc), "frame_seq": frame_seq})
                continue
            await websocket.send_json(payload)
    except WebSocketDisconnect:
        pass
    finally:
        state.active_ws_connections = max(0, state.active_ws_connections - 1)
