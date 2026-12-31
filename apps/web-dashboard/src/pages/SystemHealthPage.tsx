import { useQuery } from '@tanstack/react-query';
import { useOutletContext } from 'react-router-dom';
import {
  fetchGatewayHealth,
  fetchInferenceReady,
  fetchModelInfo,
  fetchSystemStatus,
} from '../lib/api';

function StatusPill({ ok, label }: { ok: boolean | undefined; label: string }) {
  return (
    <span
      className={`px-2 py-0.5 rounded text-xs font-mono-num border ${
        ok === true
          ? 'bg-emerald-500/15 text-[#22C55E] border-emerald-500/30'
          : ok === false
            ? 'bg-red-500/15 text-[#EF4444] border-red-500/30'
            : 'bg-slate-800 text-[#A0A8B4] border-[#283340]'
      }`}
    >
      {label}
    </span>
  );
}

export function SystemHealthPage() {
  const ctx = useOutletContext<{ wsConnected?: boolean } | null>();

  const gwQ = useQuery({
    queryKey: ['health', 'gateway'],
    queryFn: fetchGatewayHealth,
    refetchInterval: 10000,
  });

  const sysQ = useQuery({
    queryKey: ['system', 'status'],
    queryFn: fetchSystemStatus,
    refetchInterval: 10000,
  });

  const infReadyQ = useQuery({
    queryKey: ['health', 'inference-ready'],
    queryFn: fetchInferenceReady,
    refetchInterval: 10000,
  });

  const modelQ = useQuery({
    queryKey: ['health', 'model-info'],
    queryFn: fetchModelInfo,
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold text-white">System Health</h1>
        <p className="text-xs text-[#A0A8B4]">
          Live readiness and connectivity across FastAPI, NestJS, Kafka, PostgreSQL, and WebSocket
        </p>
      </div>

      <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
        <div className="bg-[#111820] border border-[#283340] rounded-lg p-4 space-y-2">
          <div className="flex justify-between items-center">
            <span className="text-sm font-semibold">FastAPI Inference</span>
            <StatusPill
              ok={infReadyQ.isSuccess ? infReadyQ.data.ready : infReadyQ.isError ? false : undefined}
              label={
                infReadyQ.isSuccess
                  ? 'READY'
                  : infReadyQ.isError
                    ? 'UNAVAILABLE'
                    : 'CHECKING'
              }
            />
          </div>
          <div className="text-xs font-mono-num text-[#A0A8B4]">
            Backend: {modelQ.data?.backend || infReadyQ.data?.backend || 'unknown'}
          </div>
        </div>

        <div className="bg-[#111820] border border-[#283340] rounded-lg p-4 space-y-2">
          <div className="flex justify-between items-center">
            <span className="text-sm font-semibold">NestJS API Gateway</span>
            <StatusPill
              ok={gwQ.isSuccess ? gwQ.data.status === 'ok' : gwQ.isError ? false : undefined}
              label={gwQ.isSuccess ? gwQ.data.status.toUpperCase() : gwQ.isError ? 'DOWN' : 'CHECKING'}
            />
          </div>
          <div className="text-xs font-mono-num text-[#A0A8B4]">
            Service: visionguard-api-gateway
          </div>
        </div>

        <div className="bg-[#111820] border border-[#283340] rounded-lg p-4 space-y-2">
          <div className="flex justify-between items-center">
            <span className="text-sm font-semibold">PostgreSQL 16</span>
            <StatusPill
              ok={sysQ.data?.database.connected}
              label={
                sysQ.data?.database.connected === true
                  ? 'CONNECTED'
                  : sysQ.isError
                    ? 'UNAVAILABLE'
                    : 'UNKNOWN'
              }
            />
          </div>
          <div className="text-xs font-mono-num text-[#A0A8B4]">Idempotent event persistence</div>
        </div>

        <div className="bg-[#111820] border border-[#283340] rounded-lg p-4 space-y-2">
          <div className="flex justify-between items-center">
            <span className="text-sm font-semibold">Apache Kafka (KRaft)</span>
            <StatusPill
              ok={sysQ.data?.kafka.connected}
              label={
                sysQ.data?.kafka.connected === true
                  ? 'CONNECTED'
                  : sysQ.isError
                    ? 'UNAVAILABLE'
                    : 'UNKNOWN'
              }
            />
          </div>
          <div className="text-xs font-mono-num text-[#A0A8B4]">
            Group: {sysQ.data?.kafka.group_id || 'unknown'} · DLQ:{' '}
            {sysQ.data?.kafka.dlq_count ?? '—'}
          </div>
        </div>

        <div className="bg-[#111820] border border-[#283340] rounded-lg p-4 space-y-2">
          <div className="flex justify-between items-center">
            <span className="text-sm font-semibold">Socket.IO WebSocket</span>
            <StatusPill
              ok={ctx?.wsConnected}
              label={ctx?.wsConnected ? 'CONNECTED' : 'DISCONNECTED'}
            />
          </div>
          <div className="text-xs font-mono-num text-[#A0A8B4]">Namespace: /ws</div>
        </div>

        <div className="bg-[#111820] border border-[#283340] rounded-lg p-4 space-y-2">
          <div className="flex justify-between items-center">
            <span className="text-sm font-semibold">Model Availability</span>
            <StatusPill
              ok={modelQ.isSuccess}
              label={modelQ.isSuccess ? 'LOADED' : 'UNAVAILABLE'}
            />
          </div>
          <div className="text-xs font-mono-num text-[#A0A8B4] truncate">
            {modelQ.data
              ? `${modelQ.data.model_size_mb} MB · ${modelQ.data.num_classes} classes`
              : 'unknown'}
          </div>
        </div>
      </div>
    </div>
  );
}
