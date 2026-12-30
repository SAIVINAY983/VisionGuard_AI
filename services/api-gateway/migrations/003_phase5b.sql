-- Phase 5B: Enterprise Auth, Audit Logs, HITL Annotations, Shifts, Health & Heatmaps

CREATE TABLE IF NOT EXISTS users (
    id SERIAL PRIMARY KEY,
    email VARCHAR(255) NOT NULL UNIQUE,
    name VARCHAR(128) NOT NULL,
    password_hash TEXT NOT NULL,
    role VARCHAR(32) NOT NULL CHECK (role IN ('ADMIN', 'SAFETY_OFFICER', 'OPERATOR')),
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS audit_logs (
    id BIGSERIAL PRIMARY KEY,
    user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
    user_email VARCHAR(255) NOT NULL,
    user_role VARCHAR(32) NOT NULL,
    action VARCHAR(64) NOT NULL,
    resource VARCHAR(128) NOT NULL,
    details JSONB NOT NULL DEFAULT '{}'::jsonb,
    ip_address VARCHAR(64),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at
    ON audit_logs (created_at DESC);

CREATE TABLE IF NOT EXISTS annotation_reviews (
    id BIGSERIAL PRIMARY KEY,
    source_id VARCHAR(128) NOT NULL,
    image_path TEXT NOT NULL,
    model_predictions JSONB NOT NULL DEFAULT '[]'::jsonb,
    reviewed_boxes JSONB NOT NULL DEFAULT '[]'::jsonb,
    reviewer_email VARCHAR(255),
    review_status VARCHAR(24) NOT NULL DEFAULT 'PENDING'
        CHECK (review_status IN ('PENDING', 'APPROVED', 'REJECTED')),
    notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    reviewed_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_annotation_reviews_status
    ON annotation_reviews (review_status, created_at DESC);

CREATE TABLE IF NOT EXISTS work_shifts (
    shift_id VARCHAR(64) PRIMARY KEY,
    name VARCHAR(64) NOT NULL,
    start_hour INTEGER NOT NULL CHECK (start_hour >= 0 AND start_hour <= 23),
    end_hour INTEGER NOT NULL CHECK (end_hour >= 0 AND end_hour <= 23),
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO work_shifts (shift_id, name, start_hour, end_hour)
VALUES
    ('shift-morning', 'Morning Shift', 6, 14),
    ('shift-afternoon', 'Afternoon Shift', 14, 22),
    ('shift-night', 'Night Shift', 22, 6)
ON CONFLICT (shift_id) DO NOTHING;

CREATE TABLE IF NOT EXISTS camera_health_events (
    id BIGSERIAL PRIMARY KEY,
    event_id UUID NOT NULL UNIQUE,
    camera_id VARCHAR(64) NOT NULL,
    health_status VARCHAR(32) NOT NULL,
    issue_type VARCHAR(64) NOT NULL,
    details JSONB NOT NULL DEFAULT '{}'::jsonb,
    detected_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS movement_heatmap_buckets (
    camera_id VARCHAR(64) NOT NULL,
    bucket_hour TIMESTAMPTZ NOT NULL,
    grid_x INTEGER NOT NULL,
    grid_y INTEGER NOT NULL,
    hit_count INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (camera_id, bucket_hour, grid_x, grid_y)
);

CREATE TABLE IF NOT EXISTS incident_notes (
    id BIGSERIAL PRIMARY KEY,
    violation_id BIGINT NOT NULL REFERENCES safety_violations(id) ON DELETE CASCADE,
    author_email VARCHAR(255) NOT NULL,
    author_role VARCHAR(32) NOT NULL,
    note TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
