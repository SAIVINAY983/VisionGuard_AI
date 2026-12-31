import { useQuery } from '@tanstack/react-query';
import { StatCard } from '../components/StatCard';
import { fetchTelemetry } from '../lib/api';

export function TelemetryPage() {
  const telQ = useQuery({
    queryKey: ['telemetry'],
    queryFn: fetchTelemetry,
    refetchInterval: 3000,
  });

  const inf = telQ.data?.inference;
  const gwKafka = telQ.data?.gateway_kafka;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold text-white">Real-Time System Telemetry</h1>
        <p className="text-xs text-[#A0A8B4]">
          Live streaming runtime metrics (distinct from controlled offline inference benchmarks)
        </p>
      </div>

      {telQ.isError && (
        <div className="p-3 rounded border border-red-500/30 bg-red-500/10 text-xs text-[#EF4444]">
          Failed to poll `/api/telemetry`.
        </div>
      )}

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          label="Active Cameras"
          value={inf ? `${inf.active_camera_count} / ${inf.registered_camera_count}` : '—'}
          accent="primary"
        />
        <StatCard
          label="Active Tracks"
          value={inf ? inf.total_active_tracks : '—'}
          sublabel="Temporary ByteTrack IDs"
          accent="success"
        />
        <StatCard
          label="Dropped Frames"
          value={inf ? inf.total_dropped_frames : '—'}
          sublabel={`Queue depth: ${inf?.total_queue_depth ?? 0}`}
          accent="warning"
        />
        <StatCard
          label="Process CPU / RAM"
          value={inf ? `${inf.process_cpu_percent}% / ${inf.process_memory_mb} MB` : '—'}
          sublabel={inf ? `Uptime: ${inf.uptime_seconds}s` : ''}
          accent="neutral"
        />
      </div>

      <div className="grid lg:grid-cols-2 gap-6">
        <div className="bg-[#111820] border border-[#283340] rounded-lg p-4 space-y-2 text-xs font-mono-num">
          <div className="text-sm font-sans font-semibold text-white mb-2">
            Kafka &amp; Host Telemetry
          </div>
          <div className="flex justify-between text-[#C8CFD8]">
            <span>Inference Kafka Published / Failed</span>
            <span>
              {inf ? `${inf.kafka_published} / ${inf.kafka_failed}` : '—'}
            </span>
          </div>
          <div className="flex justify-between text-[#C8CFD8]">
            <span>Gateway Kafka Processed / DLQ</span>
            <span>
              {gwKafka ? `${gwKafka.processed_count} / ${gwKafka.dlq_count}` : '—'}
            </span>
          </div>
          <div className="flex justify-between text-[#C8CFD8]">
            <span>Host System CPU / RAM Used</span>
            <span>
              {inf ? `${inf.system_cpu_percent}% / ${inf.system_memory_used_percent}%` : '—'}
            </span>
          </div>
        </div>

        <div className="bg-[#111820] border border-[#283340] rounded-lg p-4 space-y-2 text-xs font-mono-num">
          <div className="text-sm font-sans font-semibold text-white mb-2">
            Per-Camera Stream Metrics
          </div>
          {(inf?.streams || []).length === 0 ? (
            <div className="text-[#A0A8B4]">No active or registered streams.</div>
          ) : (
            (inf?.streams || []).map((s: any) => (
              <div key={s.camera_id} className="p-2 rounded bg-[#080B10] border border-[#283340]">
                <div className="flex justify-between text-slate-200">
                  <span>{s.camera_id}</span>
                  <span>{s.status}</span>
                </div>
                <div className="text-[#A0A8B4]">
                  in={s.input_fps}fps · proc={s.processing_fps}fps · mean={s.mean_latency_ms}ms ·
                  p95={s.p95_latency_ms}ms · drops={s.dropped_frames}
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
