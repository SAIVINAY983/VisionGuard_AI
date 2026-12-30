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

export function getEvidenceUrl(evidencePath: string | null | undefined): string | null {
  if (!evidencePath) return null;
  const parts = evidencePath.replace(/\\/g, '/').split('/');
  const file = parts[parts.length - 1];
  if (!file) return null;
  return `${ENV.inferenceBaseUrl}/evidence/${encodeURIComponent(file)}`;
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
