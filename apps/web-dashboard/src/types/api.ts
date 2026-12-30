export type ViolationStatus = 'OPEN' | 'ACKNOWLEDGED' | 'RESOLVED';

export interface BoundingBox {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

export interface DetectionDTO {
  class_id: number;
  class_name: string;
  confidence: number;
  bbox: BoundingBox;
  track_id?: number | null;
}

export interface ViolationRecord {
  id: number;
  event_id: string;
  source_id: string;
  job_id: string | null;
  violation_class: string;
  confidence: number;
  bbox: BoundingBox;
  frame_index: number;
  evidence_image_path: string | null;
  status: ViolationStatus;
  detected_at: string;
  created_at: string;
  updated_at: string;
}

export interface ViolationHistoryEntry {
  id: number;
  violation_id: number;
  from_status: ViolationStatus | null;
  to_status: ViolationStatus;
  changed_by: string;
  note: string | null;
  changed_at: string;
}

export interface ViolationDetail extends ViolationRecord {
  history: ViolationHistoryEntry[];
}

export interface ViolationsListResponse {
  data: ViolationRecord[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    total_pages: number;
  };
}

export interface AnalyticsSummary {
  total_detection_events: number;
  mean_inference_ms: number;
  total_violations: number;
  violations_by_status: Record<ViolationStatus, number>;
  violations_by_class: Record<string, number>;
  active_sources: number;
}

export interface AnalyticsTrends {
  window_hours: number;
  points: Array<{
    bucket: string;
    violation_class: string;
    count: number;
  }>;
}

export interface SystemStatusResponse {
  service: string;
  timestamp: string;
  database: { connected: boolean };
  kafka: {
    enabled: boolean;
    connected: boolean;
    group_id: string;
    processed_count: number;
    dlq_count: number;
  };
  inference_service: {
    status: string;
    service?: string;
    error?: string;
  };
}

export interface ImagePredictionResponse {
  job_id: string;
  source_id: string;
  backend: string;
  image_shape: [number, number];
  preprocess_ms: number;
  inference_ms: number;
  postprocess_ms: number;
  total_ms: number;
  detections: DetectionDTO[];
  violations_triggered: Array<{
    event_id: string;
    source_id: string;
    job_id: string | null;
    violation_class: string;
    confidence: number;
    bbox: BoundingBox;
    frame_index: number;
    evidence_image_path: string | null;
    timestamp: string;
  }>;
  annotated_image_base64: string | null;
}

export interface VideoJobAcceptedResponse {
  job_id: string;
  source_id: string;
  status: 'QUEUED';
  frame_stride: number;
  queue_depth: number;
}

export interface JobStatusResponse {
  job_id: string;
  source_id: string;
  status: 'QUEUED' | 'PROCESSING' | 'COMPLETED' | 'FAILED';
  frames_processed: number;
  detections_total: number;
  violations_total: number;
  mean_inference_ms: number;
  error: string | null;
  created_at: string;
  updated_at: string;
}

export interface InferenceModelInfo {
  backend: string;
  model_path: string;
  model_size_mb: number;
  input_size: [number, number];
  conf_threshold: number;
  iou_threshold: number;
  num_classes: number;
  class_names: string[];
}

export interface InferenceMetrics {
  images_processed: number;
  video_frames_processed: number;
  total_detections: number;
  total_violations: number;
  mean_latency_ms: number;
  p95_latency_ms: number;
  estimated_fps: number;
  queue_depth: number;
  max_queue_size: number;
  kafka_published?: number;
  kafka_failed?: number;
}
