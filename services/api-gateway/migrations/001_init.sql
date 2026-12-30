-- VisionGuard AI PostgreSQL Schema (Idempotent Migration)

CREATE TABLE IF NOT EXISTS video_sources (
    source_id VARCHAR(128) PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    source_type VARCHAR(32) NOT NULL DEFAULT 'upload',
    location VARCHAR(255),
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS inference_jobs (
    job_id UUID PRIMARY KEY,
    source_id VARCHAR(128) NOT NULL REFERENCES video_sources(source_id) ON DELETE CASCADE,
    status VARCHAR(32) NOT NULL DEFAULT 'COMPLETED',
    frames_processed INTEGER NOT NULL DEFAULT 0,
    detections_total INTEGER NOT NULL DEFAULT 0,
    violations_total INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS detection_events (
    id BIGSERIAL PRIMARY KEY,
    event_id UUID NOT NULL UNIQUE,
    source_id VARCHAR(128) NOT NULL REFERENCES video_sources(source_id) ON DELETE CASCADE,
    job_id UUID,
    frame_index INTEGER NOT NULL DEFAULT 0,
    backend VARCHAR(32) NOT NULL,
    inference_ms DOUBLE PRECISION NOT NULL,
    total_ms DOUBLE PRECISION NOT NULL,
    detection_count INTEGER NOT NULL DEFAULT 0,
    detections JSONB NOT NULL DEFAULT '[]'::jsonb,
    detected_at TIMESTAMPTZ NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_detection_events_source_time
    ON detection_events (source_id, detected_at DESC);

CREATE TABLE IF NOT EXISTS safety_violations (
    id BIGSERIAL PRIMARY KEY,
    event_id UUID NOT NULL UNIQUE,
    source_id VARCHAR(128) NOT NULL REFERENCES video_sources(source_id) ON DELETE CASCADE,
    job_id UUID,
    violation_class VARCHAR(64) NOT NULL,
    confidence DOUBLE PRECISION NOT NULL,
    bbox JSONB NOT NULL,
    frame_index INTEGER NOT NULL DEFAULT 0,
    evidence_image_path TEXT,
    status VARCHAR(24) NOT NULL DEFAULT 'OPEN'
        CHECK (status IN ('OPEN', 'ACKNOWLEDGED', 'RESOLVED')),
    detected_at TIMESTAMPTZ NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_safety_violations_status_time
    ON safety_violations (status, detected_at DESC);

CREATE INDEX IF NOT EXISTS idx_safety_violations_class_source
    ON safety_violations (violation_class, source_id, detected_at DESC);

CREATE TABLE IF NOT EXISTS violation_status_history (
    id BIGSERIAL PRIMARY KEY,
    violation_id BIGINT NOT NULL REFERENCES safety_violations(id) ON DELETE CASCADE,
    from_status VARCHAR(24),
    to_status VARCHAR(24) NOT NULL CHECK (to_status IN ('OPEN', 'ACKNOWLEDGED', 'RESOLVED')),
    changed_by VARCHAR(128) NOT NULL DEFAULT 'system',
    note TEXT,
    changed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_violation_history_violation_id
    ON violation_status_history (violation_id, changed_at DESC);
