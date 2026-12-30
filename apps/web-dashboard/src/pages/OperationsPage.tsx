import { useQuery } from '@tanstack/react-query';
import {
  Activity,
  AlertOctagon,
  CheckCircle2,
  Clock,
  Database,
  Radio,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Link } from 'react-router-dom';
import { GuidedOnboarding } from '../components/GuidedOnboarding';
import { StatCard } from '../components/StatCard';
import { StatusBadge } from '../components/StatusBadge';
import {
  fetchAnalyticsSummary,
  fetchAnalyticsTrends,
  fetchSystemStatus,
  fetchViolations,
} from '../lib/api';

export function OperationsPage() {
  const summaryQ = useQuery({
    queryKey: ['analytics', 'summary'],
    queryFn: fetchAnalyticsSummary,
    refetchInterval: 15000,
  });

  const trendsQ = useQuery({
    queryKey: ['analytics', 'trends', 24],
    queryFn: () => fetchAnalyticsTrends(24),
  });

  const recentQ = useQuery({
    queryKey: ['violations', 'recent'],
    queryFn: () => fetchViolations({ page: 1, limit: 6 }),
  });

  const sysQ = useQuery({
    queryKey: ['system', 'status'],
    queryFn: fetchSystemStatus,
    refetchInterval: 15000,
  });

  const summary = summaryQ.data;
  const classData = summary
    ? Object.entries(summary.violations_by_class).map(([name, count]) => ({
        name,
        count,
      }))
    : [];

  const trendMap = new Map<string, number>();
  for (const pt of trendsQ.data?.points || []) {
    const label = new Date(pt.bucket).toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
    });
    trendMap.set(label, (trendMap.get(label) || 0) + pt.count);
  }
  const trendData = Array.from(trendMap.entries()).map(([time, count]) => ({
    time,
    count,
  }));

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <div>
          <h1 className="text-xl font-semibold text-white">Operations Overview</h1>
          <p className="text-xs text-slate-400">
            Live operational telemetry from PostgreSQL, Kafka, and FastAPI
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs font-mono-num">
          <span
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded border ${
              sysQ.data?.database.connected
                ? 'border-emerald-500/30 bg-emerald-500/10 text-[#22C55E]'
                : 'border-slate-700 bg-[#111C2E] text-slate-400'
            }`}
          >
            <Database className="w-3.5 h-3.5" />
            PG: {sysQ.data?.database.connected ? 'UP' : 'UNKNOWN'}
          </span>
          <span
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded border ${
              sysQ.data?.kafka.connected
                ? 'border-emerald-500/30 bg-emerald-500/10 text-[#22C55E]'
                : 'border-slate-700 bg-[#111C2E] text-slate-400'
            }`}
          >
            <Radio className="w-3.5 h-3.5" />
            KAFKA: {sysQ.data?.kafka.connected ? 'UP' : 'UNKNOWN'}
          </span>
          <span
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded border ${
              sysQ.data?.inference_service.status === 'ok'
                ? 'border-emerald-500/30 bg-emerald-500/10 text-[#22C55E]'
                : 'border-slate-700 bg-[#111C2E] text-slate-400'
            }`}
          >
            <Activity className="w-3.5 h-3.5" />
            INFERENCE: {sysQ.data?.inference_service.status?.toUpperCase() || 'UNKNOWN'}
          </span>
        </div>
      </div>

      <GuidedOnboarding />

      {summaryQ.isError && (
        <div className="p-3 rounded border border-red-500/30 bg-red-500/10 text-sm text-[#EF4444]">
          Failed to load analytics summary from API gateway.
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          label="Total Detection Events"
          value={summary ? summary.total_detection_events : '—'}
          sublabel={summary ? `Mean inference: ${summary.mean_inference_ms} ms` : 'Loading...'}
          accent="primary"
          icon={<Activity className="w-4 h-4" />}
        />
        <StatCard
          label="Open Violations"
          value={summary ? summary.violations_by_status.OPEN ?? 0 : '—'}
          sublabel="Requires operator review"
          accent="danger"
          icon={<AlertOctagon className="w-4 h-4" />}
        />
        <StatCard
          label="Acknowledged"
          value={summary ? summary.violations_by_status.ACKNOWLEDGED ?? 0 : '—'}
          sublabel="In-progress remediation"
          accent="warning"
          icon={<Clock className="w-4 h-4" />}
        />
        <StatCard
          label="Resolved Violations"
          value={summary ? summary.violations_by_status.RESOLVED ?? 0 : '—'}
          sublabel={`Active sources: ${summary?.active_sources ?? 0}`}
          accent="success"
          icon={<CheckCircle2 className="w-4 h-4" />}
        />
      </div>

      {/* Charts */}
      <div className="grid lg:grid-cols-2 gap-6">
        <div className="bg-[#111C2E] border border-slate-800 rounded-lg p-4">
          <h2 className="text-sm font-semibold text-white mb-4">
            Violation Trends (Last 24h)
          </h2>
          {trendData.length === 0 ? (
            <div className="h-56 flex items-center justify-center text-xs text-slate-400">
              No violation trend data recorded yet.
            </div>
          ) : (
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={trendData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" />
                  <XAxis dataKey="time" stroke="#94A3B8" fontSize={11} />
                  <YAxis stroke="#94A3B8" fontSize={11} allowDecimals={false} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#0B1120',
                      borderColor: '#334155',
                      fontSize: '12px',
                    }}
                  />
                  <Bar dataKey="count" fill="#38BDF8" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="bg-[#111C2E] border border-slate-800 rounded-lg p-4">
          <h2 className="text-sm font-semibold text-white mb-4">
            Violation Class Distribution
          </h2>
          {classData.length === 0 ? (
            <div className="h-56 flex items-center justify-center text-xs text-slate-400">
              No violation classes recorded yet.
            </div>
          ) : (
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={classData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" />
                  <XAxis dataKey="name" stroke="#94A3B8" fontSize={11} />
                  <YAxis stroke="#94A3B8" fontSize={11} allowDecimals={false} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#0B1120',
                      borderColor: '#334155',
                      fontSize: '12px',
                    }}
                  />
                  <Bar dataKey="count" fill="#EF4444" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>

      {/* Recent Safety Alerts */}
      <div className="bg-[#111C2E] border border-slate-800 rounded-lg overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-800 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-white">Recent Safety Alerts</h2>
          <Link to="/violations" className="text-xs text-[#38BDF8] hover:underline">
            Manage All →
          </Link>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="text-xs uppercase text-slate-400 bg-[#0B1120] border-b border-slate-800">
              <tr>
                <th className="px-4 py-2.5">Class</th>
                <th className="px-4 py-2.5">Source</th>
                <th className="px-4 py-2.5">Confidence</th>
                <th className="px-4 py-2.5">Status</th>
                <th className="px-4 py-2.5">Detected At</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800">
              {(recentQ.data?.data || []).map((v) => (
                <tr key={v.id} className="hover:bg-slate-800/40">
                  <td className="px-4 py-2.5 font-mono-num text-red-400">{v.violation_class}</td>
                  <td className="px-4 py-2.5 font-mono-num text-slate-300">{v.source_id}</td>
                  <td className="px-4 py-2.5 font-mono-num text-slate-300">
                    {(v.confidence * 100).toFixed(1)}%
                  </td>
                  <td className="px-4 py-2.5">
                    <StatusBadge status={v.status} />
                  </td>
                  <td className="px-4 py-2.5 text-xs font-mono-num text-slate-400">
                    {new Date(v.detected_at).toLocaleString()}
                  </td>
                </tr>
              ))}
              {!recentQ.isLoading && (recentQ.data?.data.length ?? 0) === 0 && (
                <tr>
                  <td colSpan={5} className="px-4 py-6 text-center text-xs text-slate-400">
                    No violations recorded yet. Upload an image or video in Detection Studio.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
