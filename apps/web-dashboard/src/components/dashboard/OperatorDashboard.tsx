import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import {
  Camera,
  Cctv,
  Maximize2,
  Minimize2,
  Radio,
  Video,
} from 'lucide-react';
import { fetchViolations, gatewayApi } from '../../lib/api';
import { StatusBadge } from '../StatusBadge';
import {
  DashboardHeader,
  EmptyState,
  MetricTile,
  SkeletonBlock,
} from './SharedDashboardComponents';

export function OperatorDashboard() {
  const [focusedCameraId, setFocusedCameraId] = useState<string | null>(null);
  const camerasQ = useQuery({
    queryKey: ['cameras'],
    queryFn: async () => (await gatewayApi.get('/cameras')).data,
    refetchInterval: 10000,
  });
  const telemetryQ = useQuery({
    queryKey: ['telemetry'],
    queryFn: async () => (await gatewayApi.get('/telemetry')).data,
    refetchInterval: 5000,
  });
  const eventsQ = useQuery({
    queryKey: ['violations', 'operator-feed'],
    queryFn: () => fetchViolations({ limit: 8 }),
    refetchInterval: 10000,
  });

  const cameras: any[] = Array.isArray(camerasQ.data) ? camerasQ.data : [];
  const streams: any[] = Array.isArray(telemetryQ.data?.inference?.streams)
    ? telemetryQ.data.inference.streams
    : [];
  const events = eventsQ.data?.data || [];

  const totalDropped = streams.reduce((sum, s) => sum + (s.dropped_frames || 0), 0);
  const avgLatency =
    streams.length > 0
      ? (streams.reduce((sum, s) => sum + (s.mean_latency_ms || 0), 0) / streams.length).toFixed(1)
      : '—';
  const totalFps =
    streams.length > 0
      ? streams.reduce((sum, s) => sum + (s.processing_fps || 0), 0).toFixed(1)
      : '0.0';

  return (
    <div className="space-y-6">
      <DashboardHeader
        eyebrow="Live Operations Center"
        title="Camera Monitoring & Alert Feed"
        subtitle="Streams remain idle until manually started to protect local CPU resources"
        actions={
          <>
            <Link
              to="/live-monitoring"
              className="vg-mono inline-flex items-center gap-1.5 bg-[#C5F467] px-3.5 py-2 text-[11px] font-semibold uppercase tracking-wider text-[#080B10] hover:bg-[#d4f98a]"
            >
              <Radio className="h-3.5 w-3.5" /> Open Live Stream
            </Link>
            <Link
              to="/detect"
              className="vg-mono inline-flex items-center gap-1.5 border border-[#283340] bg-[#111820] px-3.5 py-2 text-[11px] uppercase tracking-wider text-[#F1F3F5] hover:border-[#C5F467]"
            >
              <Camera className="h-3.5 w-3.5 text-[#C5F467]" /> Image Detect
            </Link>
            <Link
              to="/video"
              className="vg-mono inline-flex items-center gap-1.5 border border-[#283340] bg-[#111820] px-3.5 py-2 text-[11px] uppercase tracking-wider text-[#F1F3F5] hover:border-[#C5F467]"
            >
              <Video className="h-3.5 w-3.5 text-[#C5F467]" /> Video Analysis
            </Link>
          </>
        }
      />

      {/* Live Stream Telemetry Strip */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <MetricTile
          label="Active Streams"
          value={streams.filter((s) => s.status === 'RUNNING').length}
          sublabel={`${cameras.length} registered camera(s)`}
          tone="lime"
        />
        <MetricTile
          label="Aggregate Processing FPS"
          value={totalFps}
          sublabel="Live stream telemetry (not benchmark)"
          tone="info"
        />
        <MetricTile
          label="Mean Inference Latency"
          value={avgLatency === '—' ? '—' : `${avgLatency} ms`}
          sublabel="Across active streams"
          tone="neutral"
        />
        <MetricTile
          label="Dropped Frames"
          value={totalDropped}
          sublabel="Bounded latest-frame backpressure"
          tone={totalDropped > 0 ? 'warning' : 'success'}
        />
      </div>

      {/* Camera Grid + Live Event Feed */}
      <div className="grid gap-6 lg:grid-cols-12">
        <section className="space-y-4 lg:col-span-8">
          <div className="flex items-center justify-between">
            <h2 className="vg-display flex items-center gap-2 text-base font-semibold text-[#F1F3F5]">
              <Cctv className="h-4 w-4 text-[#C5F467]" /> Camera Grid
            </h2>
            <Link
              to="/cameras"
              className="vg-mono text-[10px] uppercase tracking-wider text-[#C5F467] hover:underline"
            >
              Manage Cameras →
            </Link>
          </div>

          {camerasQ.isLoading ? (
            <SkeletonBlock className="h-64 w-full" />
          ) : cameras.length === 0 ? (
            <EmptyState
              title="No cameras registered"
              description="Register a browser webcam, RTSP source, or simulated MP4 stream to start monitoring."
              actionLabel="Open Live Monitoring"
              actionTo="/live-monitoring"
            />
          ) : (
            <div className={`grid gap-4 ${focusedCameraId ? 'grid-cols-1' : 'sm:grid-cols-2'}`}>
              {cameras
                .filter((c) => !focusedCameraId || c.camera_id === focusedCameraId)
                .map((cam) => {
                  const isSim =
                    cam.source_type === 'simulated_video' ||
                    String(cam.name).includes('[SIMULATED]');
                  const liveStat = streams.find((s) => s.camera_id === cam.camera_id);
                  const isRunning = liveStat?.status === 'RUNNING';
                  return (
                    <div
                      key={cam.camera_id}
                      className="overflow-hidden border border-[#283340] bg-[#111820]"
                    >
                      <div className="flex items-center justify-between border-b border-[#283340] px-3 py-2">
                        <div className="min-w-0">
                          <div className="truncate text-xs font-medium text-[#F1F3F5]">
                            {cam.name}
                          </div>
                          <div className="vg-mono text-[10px] text-[#A0A8B4]">
                            {cam.camera_id} • {cam.industrial_zone}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            setFocusedCameraId(
                              focusedCameraId === cam.camera_id ? null : cam.camera_id,
                            )
                          }
                          aria-label={focusedCameraId === cam.camera_id ? 'Exit focus' : 'Focus camera'}
                          className="inline-flex h-7 w-7 items-center justify-center border border-[#283340] text-[#A0A8B4] hover:border-[#C5F467] hover:text-[#F1F3F5]"
                        >
                          {focusedCameraId === cam.camera_id ? (
                            <Minimize2 className="h-3.5 w-3.5" />
                          ) : (
                            <Maximize2 className="h-3.5 w-3.5" />
                          )}
                        </button>
                      </div>

                      <div className="relative flex aspect-video flex-col items-center justify-center bg-[#080B10] px-4 text-center">
                        <span
                          className={`vg-mono absolute left-2.5 top-2.5 border px-2 py-0.5 text-[9px] uppercase tracking-wider ${
                            isRunning
                              ? 'border-[#22C55E]/40 bg-[#22C55E]/15 text-[#22C55E]'
                              : isSim
                                ? 'border-[#F59E0B]/40 bg-[#F59E0B]/10 text-[#F59E0B]'
                                : 'border-[#283340] bg-[#151C26] text-[#A0A8B4]'
                          }`}
                        >
                          {isRunning ? 'ACTIVE STREAM' : isSim ? 'SIMULATED · IDLE' : 'DISCONNECTED'}
                        </span>
                        <Radio className="h-7 w-7 text-[#283340]" />
                        <p className="mt-2 text-xs text-[#A0A8B4]">
                          {isRunning
                            ? `Tracking ${liveStat?.active_tracks ?? 0} temp ID(s) @ ${liveStat?.processing_fps ?? 0} FPS`
                            : 'Stream paused — open Live Monitoring to start'}
                        </p>
                      </div>

                      <div className="flex items-center justify-between border-t border-[#283340] px-3 py-2 vg-mono text-[10px]">
                        <span className="text-[#A0A8B4]">
                          Target: {cam.target_fps} FPS
                        </span>
                        <Link
                          to="/live-monitoring"
                          className="text-[#C5F467] hover:underline uppercase tracking-wider"
                        >
                          Controls →
                        </Link>
                      </div>
                    </div>
                  );
                })}
            </div>
          )}
        </section>

        {/* Live Event Feed */}
        <section className="border border-[#283340] bg-[#111820] p-5 space-y-4 lg:col-span-4">
          <div className="flex items-center justify-between">
            <h2 className="vg-display text-base font-semibold text-[#F1F3F5]">
              Live Event Feed
            </h2>
            <Link
              to="/incidents"
              className="vg-mono text-[10px] uppercase tracking-wider text-[#C5F467] hover:underline"
            >
              Incidents →
            </Link>
          </div>

          {eventsQ.isLoading ? (
            <SkeletonBlock className="h-56 w-full" />
          ) : events.length === 0 ? (
            <EmptyState
              title="No recent events"
              description="Confirmed violations appear here in real time."
            />
          ) : (
            <div className="divide-y divide-[#283340]">
              {events.map((evt: any) => (
                <div key={evt.id} className="space-y-1 py-3 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="vg-mono font-medium text-[#F1F3F5]">
                      {evt.violation_class}
                    </span>
                    <StatusBadge status={evt.status} />
                  </div>
                  <div className="flex items-center justify-between vg-mono text-[10px] text-[#A0A8B4]">
                    <span>{evt.source_id}</span>
                    <span>{new Date(evt.detected_at).toLocaleTimeString()}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
