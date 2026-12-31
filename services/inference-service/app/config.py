"""Configuration for the VisionGuard AI FastAPI inference service."""

from __future__ import annotations

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    service_name: str = "visionguard-inference-service"
    service_version: str = "0.3.0"
    inference_host: str = "0.0.0.0"
    inference_port: int = 8000
    log_level: str = "INFO"

    # Model & Inference Engine
    inference_backend: str = "onnx"
    default_model_profile: str = "balanced"
    model_manifest_path: str = "ml/models/manifest.json"
    onnx_model_path: str = "ml/models/best.onnx"
    pt_model_path: str = "ml/models/best.pt"
    onnx_intra_op_threads: int = 6
    onnx_inter_op_threads: int = 1
    confidence_threshold: float = 0.25
    iou_threshold: float = 0.45

    # Security & Evidence Authorization
    jwt_secret: str = "visionguard-local-dev-secret"
    cors_origin: str = "*"
    evidence_auth_required: bool = True
    model_auth_required: bool = True
    allow_private_rtsp: bool = True

    # Violation Detection & Persistent Evidence Storage
    violation_confidence_threshold: float = 0.35
    temporal_confirm_frames: int = 2
    dedup_cooldown_seconds: float = 30.0
    dedup_iou_threshold: float = 0.35
    evidence_dir: str = "data/evidence"
    evidence_storage_backend: str = "local"
    supabase_url: str = ""
    supabase_service_role_key: str = ""
    supabase_storage_bucket: str = "visionguard-evidence"
    evidence_retention_days: int = 7
    evidence_signed_url_ttl_seconds: int = 300

    # Video & Queue Backpressure
    video_frame_stride: int = 5
    max_upload_mb: int = 50
    max_queue_size: int = 8
    worker_threads: int = 2
    max_ws_connections: int = 8
    max_ws_frame_bytes: int = 2 * 1024 * 1024
    default_stream_fps: float = 4.0

    # Kafka
    kafka_enabled: bool = True
    kafka_brokers: str = "localhost:9092"
    kafka_security_protocol: str = "PLAINTEXT"
    kafka_sasl_mechanism: str = ""
    kafka_sasl_username: str = ""
    kafka_sasl_password: str = ""
    kafka_ssl_ca_location: str = ""
    kafka_ssl_certificate_location: str = ""
    kafka_ssl_key_location: str = ""
    kafka_topic_detections: str = "visionguard.detections"
    kafka_topic_violations: str = "visionguard.violations"
    kafka_topic_system_events: str = "visionguard.system-events"
    kafka_topic_dead_letter: str = "visionguard.dead-letter"
    kafka_retries: int = 3


settings = Settings()
