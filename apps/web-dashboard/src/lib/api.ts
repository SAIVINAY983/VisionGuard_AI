import axios from 'axios';
import { ENV } from '../config/env';
import type {
  AnalyticsSummary,
  AnalyticsTrends,
  ImagePredictionResponse,
  InferenceMetrics,
  InferenceModelInfo,
  JobStatusResponse,
  SystemStatusResponse,
  VideoJobAcceptedResponse,
  ViolationDetail,
  ViolationsListResponse,
  ViolationStatus,
} from '../types/api';

export const gatewayApi = axios.create({
  baseURL: ENV.apiBaseUrl,
  timeout: 15000,
});

export const inferenceApi = axios.create({
  baseURL: ENV.inferenceBaseUrl,
  timeout: 60000,
});

export function getAuthToken(): string | null {
  try {
    const raw = localStorage.getItem('vg_auth_session');
    if (!raw) return null;
    return JSON.parse(raw)?.token || null;
  } catch {
    return null;
  }
}

export function getEvidenceUrl(evidencePath: string | null | undefined): string | null {
  if (!evidencePath) return null;
  const parts = evidencePath.replace(/\\/g, '/').split('/');
  const file = parts[parts.length - 1];
  if (!file) return null;
  const token = getAuthToken();
  const base = `${ENV.inferenceBaseUrl}/evidence/${encodeURIComponent(file)}`;
  return token ? `${base}?token=${encodeURIComponent(token)}` : base;
}

export async function fetchAnalyticsSummary(): Promise<AnalyticsSummary> {
  const { data } = await gatewayApi.get<AnalyticsSummary>('/analytics/summary');
  return data;
}

export async function fetchAnalyticsTrends(hours = 24): Promise<AnalyticsTrends> {
  const { data } = await gatewayApi.get<AnalyticsTrends>('/analytics/trends', {
    params: { hours },
  });
  return data;
}

export async function fetchViolations(params: {
  page?: number;
  limit?: number;
  status?: ViolationStatus | '';
  violation_class?: string;
  source_id?: string;
}): Promise<ViolationsListResponse> {
  const cleanParams: Record<string, string | number> = {
    page: params.page ?? 1,
    limit: params.limit ?? 15,
  };
  if (params.status) cleanParams.status = params.status;
  if (params.violation_class) cleanParams.violation_class = params.violation_class;
  if (params.source_id) cleanParams.source_id = params.source_id;
  const { data } = await gatewayApi.get<ViolationsListResponse>('/violations', {
    params: cleanParams,
  });
  return data;
}

export async function fetchViolationDetail(id: number): Promise<ViolationDetail> {
  const { data } = await gatewayApi.get<ViolationDetail>(`/violations/${id}`);
  return data;
}

export async function updateViolationStatus(
  id: number,
  payload: { status: ViolationStatus; changed_by?: string; note?: string },
) {
  const { data } = await gatewayApi.patch(`/violations/${id}/status`, payload);
  return data;
}

export async function fetchSystemStatus(): Promise<SystemStatusResponse> {
  const { data } = await gatewayApi.get<SystemStatusResponse>('/system/status');
  return data;
}

export async function fetchGatewayHealth(): Promise<{ status: string; database: string }> {
  const { data } = await gatewayApi.get('/health');
  return data;
}

export async function fetchInferenceReady(): Promise<{ ready: boolean; backend: string }> {
  const { data } = await inferenceApi.get('/ready');
  return data;
}

export async function fetchModelInfo(): Promise<InferenceModelInfo> {
  const { data } = await inferenceApi.get<InferenceModelInfo>('/model/info');
  return data;
}

export async function fetchInferenceMetrics(): Promise<InferenceMetrics> {
  const { data } = await inferenceApi.get<InferenceMetrics>('/metrics');
  return data;
}

export async function submitImageInference(params: {
  file: File;
  sourceId: string;
  confThreshold: number;
  iouThreshold: number;
}): Promise<ImagePredictionResponse> {
  const form = new FormData();
  form.append('file', params.file);
  form.append('source_id', params.sourceId);
  const { data } = await inferenceApi.post<ImagePredictionResponse>('/predict/image', form, {
    params: {
      conf_threshold: params.confThreshold,
      iou_threshold: params.iouThreshold,
      include_annotated: true,
    },
  });
  return data;
}

export async function submitVideoJob(params: {
  file: File;
  sourceId: string;
  frameStride: number;
}): Promise<VideoJobAcceptedResponse> {
  const form = new FormData();
  form.append('file', params.file);
  form.append('source_id', params.sourceId);
  const { data } = await inferenceApi.post<VideoJobAcceptedResponse>('/predict/video', form, {
    params: { frame_stride: params.frameStride },
  });
  return data;
}

export async function fetchJobStatus(jobId: string): Promise<JobStatusResponse> {
  const { data } = await inferenceApi.get<JobStatusResponse>(`/jobs/${jobId}`);
  return data;
}

// --- Phase 5A: Cameras, Zones, Rules, Telemetry ---

export async function fetchCameras() {
  const { data } = await gatewayApi.get('/cameras');
  return data;
}

export async function createCamera(payload: {
  camera_id: string;
  name: string;
  industrial_zone: string;
  source_type: string;
  source_uri?: string;
  target_fps: number;
}) {
  const { data } = await gatewayApi.post('/cameras', payload);
  return data;
}

export async function controlCamera(cameraId: string, action: 'start' | 'stop' | 'restart') {
  const { data } = await gatewayApi.post(`/cameras/${encodeURIComponent(cameraId)}/${action}`);
  return data;
}

export async function deleteCamera(cameraId: string) {
  const { data } = await gatewayApi.delete(`/cameras/${encodeURIComponent(cameraId)}`);
  return data;
}

export async function fetchZones(cameraId?: string) {
  const { data } = await gatewayApi.get('/zones', {
    params: cameraId ? { camera_id: cameraId } : undefined,
  });
  return data;
}

export async function upsertZone(payload: {
  zone_id: string;
  camera_id: string;
  name: string;
  polygon: [number, number][];
  enabled: boolean;
  cooldown_seconds: number;
}) {
  const { data } = await gatewayApi.post('/zones', payload);
  return data;
}

export async function deleteZone(zoneId: string) {
  const { data } = await gatewayApi.delete(`/zones/${encodeURIComponent(zoneId)}`);
  return data;
}

export async function fetchRules() {
  const { data } = await gatewayApi.get('/rules');
  return data;
}

export async function upsertRule(cameraId: string, payload: Record<string, any>) {
  const { data } = await gatewayApi.put(`/rules/${encodeURIComponent(cameraId)}`, payload);
  return data;
}

export async function fetchTelemetry() {
  const { data } = await gatewayApi.get('/telemetry');
  return data;
}
