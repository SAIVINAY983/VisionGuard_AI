import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  fetchAnalyticsSummary,
  fetchAnalyticsTrends,
  fetchInferenceMetrics,
} from '../lib/api';

const STATUS_COLORS: Record<string, string> = {
  OPEN: '#EF4444',
  ACKNOWLEDGED: '#F59E0B',
  RESOLVED: '#22C55E',
};

export function AnalyticsPage() {
  const [hours, setHours] = useState(24);

  const summaryQ = useQuery({
    queryKey: ['analytics', 'summary'],
    queryFn: fetchAnalyticsSummary,
  });

  const trendsQ = useQuery({
    queryKey: ['analytics', 'trends', hours],
    queryFn: () => fetchAnalyticsTrends(hours),
  });

  const infMetricsQ = useQuery({
    queryKey: ['inference', 'metrics'],
    queryFn: fetchInferenceMetrics,
    retry: 1,
  });

  const statusData = summaryQ.data
    ? Object.entries(summaryQ.data.violations_by_status).map(([name, value]) => ({
        name,
        value,
      }))
    : [];

  const classData = summaryQ.data
    ? Object.entries(summaryQ.data.violations_by_class).map(([name, count]) => ({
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
  const trendData = Array.from(trendMap.entries()).map(([bucket, count]) => ({
    bucket,
    count,
  }));

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <div>
          <h1 className="text-xl font-semibold text-white">Safety Analytics</h1>
          <p className="text-xs text-[#A0A8B4]">
            Backend-driven incident trends, class counts, and inference performance
          </p>
        </div>
        <select
          value={hours}
          onChange={(e) => setHours(Number(e.target.value))}
          className="bg-[#111820] border border-[#283340] rounded px-3 py-1.5 text-xs font-mono-num"
        >
          <option value={6}>Last 6 hours</option>
          <option value={24}>Last 24 hours</option>
          <option value={72}>Last 72 hours</option>
          <option value={168}>Last 7 days</option>
        </select>
      </div>

      {(summaryQ.isError || trendsQ.isError) && (
        <div className="p-3 rounded border border-red-500/30 bg-red-500/10 text-xs text-[#EF4444]">
          Error loading analytics data from NestJS API Gateway.
        </div>
      )}

      <div className="grid lg:grid-cols-2 gap-6">
        <div className="bg-[#111820] border border-[#283340] rounded-lg p-4">
          <h2 className="text-sm font-semibold text-white mb-4">Violation Trends</h2>
          {trendsQ.isLoading ? (
            <div className="h-60 flex items-center justify-center text-xs text-[#A0A8B4]">
              Loading trends...
            </div>
          ) : trendData.length === 0 ? (
            <div className="h-60 flex items-center justify-center text-xs text-[#A0A8B4]">
              No violations in the selected time window.
            </div>
          ) : (
            <div className="h-60">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={trendData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" />
                  <XAxis dataKey="bucket" stroke="#94A3B8" fontSize={11} />
                  <YAxis stroke="#94A3B8" fontSize={11} allowDecimals={false} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#080B10',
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

        <div className="bg-[#111820] border border-[#283340] rounded-lg p-4">
          <h2 className="text-sm font-semibold text-white mb-4">
            Incident Status Distribution
          </h2>
          {statusData.every((d) => d.value === 0) ? (
            <div className="h-60 flex items-center justify-center text-xs text-[#A0A8B4]">
              No incidents recorded yet.
            </div>
          ) : (
            <div className="h-60">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={statusData}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    outerRadius={80}
                    label
                  >
                    {statusData.map((entry) => (
                      <Cell key={entry.name} fill={STATUS_COLORS[entry.name] || '#38BDF8'} />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#080B10',
                      borderColor: '#334155',
                      fontSize: '12px',
                    }}
                  />
                </PieChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="bg-[#111820] border border-[#283340] rounded-lg p-4">
          <h2 className="text-sm font-semibold text-white mb-4">
            Violation Class Distribution
          </h2>
          {classData.length === 0 ? (
            <div className="h-60 flex items-center justify-center text-xs text-[#A0A8B4]">
              No violation classes recorded yet.
            </div>
          ) : (
            <div className="h-60">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={classData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" />
                  <XAxis dataKey="name" stroke="#94A3B8" fontSize={11} />
                  <YAxis stroke="#94A3B8" fontSize={11} allowDecimals={false} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#080B10',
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

        <div className="bg-[#111820] border border-[#283340] rounded-lg p-4 space-y-4">
          <h2 className="text-sm font-semibold text-white">
            Live Inference &amp; Detection Telemetry
          </h2>
          {infMetricsQ.isError ? (
            <div className="text-xs text-[#A0A8B4]">
              Inference metrics unavailable (FastAPI `/metrics` unreachable).
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3 text-xs font-mono-num">
              <div className="bg-[#080B10] border border-[#283340] rounded p-3">
                <div className="text-[#A0A8B4]">Images Processed</div>
                <div className="text-lg text-white mt-0.5">
                  {infMetricsQ.data?.images_processed ?? '—'}
                </div>
              </div>
              <div className="bg-[#080B10] border border-[#283340] rounded p-3">
                <div className="text-[#A0A8B4]">Video Frames Processed</div>
                <div className="text-lg text-white mt-0.5">
                  {infMetricsQ.data?.video_frames_processed ?? '—'}
                </div>
              </div>
              <div className="bg-[#080B10] border border-[#283340] rounded p-3">
                <div className="text-[#A0A8B4]">Mean / P95 Latency</div>
                <div className="text-lg text-[#38BDF8] mt-0.5">
                  {infMetricsQ.data
                    ? `${infMetricsQ.data.mean_latency_ms} / ${infMetricsQ.data.p95_latency_ms} ms`
                    : '—'}
                </div>
              </div>
              <div className="bg-[#080B10] border border-[#283340] rounded p-3">
                <div className="text-[#A0A8B4]">DB Mean Inference</div>
                <div className="text-lg text-slate-100 mt-0.5">
                  {summaryQ.data ? `${summaryQ.data.mean_inference_ms} ms` : '—'}
                </div>
              </div>
            </div>
          )}
          <div className="text-xs text-[#A0A8B4] border-t border-[#283340] pt-3">
            Note: Worker compliance percentages are intentionally omitted; raw detection counts are
            not used to infer worker-level compliance due to occlusion.
          </div>
        </div>
      </div>
    </div>
  );
}
