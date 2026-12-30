-- Phase 5A: Multi-Camera, Restricted Zones, Safety Rules & Extended Incidents

CREATE TABLE IF NOT EXISTS cameras (
    camera_id VARCHAR(64) PRIMARY KEY,
    name VARCHAR(128) NOT NULL,
    industrial_zone VARCHAR(128) NOT NULL DEFAULT 'General Site',
    source_type VARCHAR(32) NOT NULL CHECK (source_type IN ('webcam_ws', 'rtsp', 'usb', 'simulated_video')),
    source_config JSONB NOT NULL DEFAULT '{}'::jsonb,
    target_fps DOUBLE PRECISION NOT NULL DEFAULT 4.0,
    enabled BOOLEAN NOT NULL DEFAULT TRUE,
    connection_status VARCHAR(32) NOT NULL DEFAULT 'IDLE',
    last_heartbeat TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS restricted_zones (
    zone_id VARCHAR(64) PRIMARY KEY,
    camera_id VARCHAR(64) NOT NULL REFERENCES cameras(camera_id) ON DELETE CASCADE,
    name VARCHAR(128) NOT NULL,
    polygon JSONB NOT NULL, -- Normalized [[x, y], ...] in [0, 1]
    enabled BOOLEAN NOT NULL DEFAULT TRUE,
    cooldown_seconds DOUBLE PRECISION NOT NULL DEFAULT 30.0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_restricted_zones_camera
    ON restricted_zones (camera_id, enabled);

CREATE TABLE IF NOT EXISTS safety_rules (
    rule_id VARCHAR(64) PRIMARY KEY,
    camera_id VARCHAR(64) REFERENCES cameras(camera_id) ON DELETE CASCADE,
    industrial_zone VARCHAR(128),
    helmet_required BOOLEAN NOT NULL DEFAULT TRUE,
    vest_required BOOLEAN NOT NULL DEFAULT TRUE,
    restricted_zone_enabled BOOLEAN NOT NULL DEFAULT TRUE,
    max_occupancy INTEGER, -- Experimental tracked-person estimate
    persistent_duration_sec DOUBLE PRECISION NOT NULL DEFAULT 0.5,
    confidence_threshold DOUBLE PRECISION NOT NULL DEFAULT 0.35,
    cooldown_seconds DOUBLE PRECISION NOT NULL DEFAULT 30.0,
    severity VARCHAR(16) NOT NULL DEFAULT 'HIGH' CHECK (severity IN ('LOW', 'MEDIUM', 'HIGH', 'CRITICAL')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE safety_violations
    ADD COLUMN IF NOT EXISTS track_id INTEGER,
    ADD COLUMN IF NOT EXISTS zone_id VARCHAR(64),
    ADD COLUMN IF NOT EXISTS severity VARCHAR(16) NOT NULL DEFAULT 'HIGH',
    ADD COLUMN IF NOT EXISTS duration_sec DOUBLE PRECISION NOT NULL DEFAULT 0.0,
    ADD COLUMN IF NOT EXISTS clip_path TEXT;

CREATE INDEX IF NOT EXISTS idx_safety_violations_severity
    ON safety_violations (severity, status, detected_at DESC);
