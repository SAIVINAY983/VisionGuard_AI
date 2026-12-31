import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import {
  AlertOctagon,
  ArrowUpRight,
  CheckCircle2,
  FileSpreadsheet,
  HardHat,
  PenTool,
  Sliders,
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
import {
  fetchAnalyticsSummary,
  fetchAnalyticsTrends,
  fetchViolations,
  gatewayApi,
  getEvidenceUrl,
} from '../../lib/api';
import { StatusBadge } from '../StatusBadge';
import {
  DashboardHeader,
  EmptyState,
  ErrorBanner,
  MetricTile,
  SeverityBadge,
  SkeletonBlock,
} from './SharedDashboardComponents';

export function SafetyOfficerDashboard() {
  const summaryQ = useQuery({
    queryKey: ['analytics', 'summary'],
    queryFn: fetchAnalyticsSummary,
    refetchInterval: 15000,
  });
  const trendsQ = useQuery({
    queryKey: ['analytics', 'trends', 24],
    queryFn: () => fetchAnalyticsTrends(24),
  });
  const queueQ = useQuery({
    queryKey: ['violations', 'officer-queue'],
    queryFn: () => fetchViolations({ limit: 8 }),
  });
  const annotationsQ = useQuery({
    queryKey: ['annotations', 'pending'],
    queryFn: async () => (await gatewayApi.get('/annotations', { params: { status: 'PENDING' } })).data,
  });
  const rulesQ = useQuery({
    queryKey: ['rules'],
    queryFn: async () => (await gatewayApi.get('/rules')).data,
  });

  const summary = summaryQ.data;
  const queue = queueQ.data?.data || [];
  const criticalCount = queue.filter(
    (v: any) => v.severity === 'CRITICAL' || v.severity === 'HIGH',
  ).length;
  const pendingReviews = Array.isArray(annotationsQ.data) ? annotationsQ.data.length : 0;
  const rules: any[] = Array.isArray(rulesQ.data) ? rulesQ.data : [];

  const classData = Object.entries(summary?.violations_by_class || {}).map(([name, count]) => ({
    name,
    count,
  }));

  const trendMap = new Map<string, number>();
  for (const pt of trendsQ.data?.points || []) {
    const label = new Date(pt.bucket).toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
    });
    trendMap.set(label, (trendMap.get(label) || 0) + pt.count);
  }
  const trendData = Array.from(trendMap.entries()).map(([time, count]) => ({ time, count }));

  return (
    <div className="space-y-6">
      <DashboardHeader
        eyebrow="Safety Intelligence Center"
        title="Risk Assessment & Investigation Queue"
        subtitle="Prioritized violations, evidence snapshots, annotation backlog, and shift reporting"
        actions={
          <>
            <Link
              to="/reports"
              className="vg-mono inline-flex items-center gap-1.5 bg-[#C5F467] px-3.5 py-2 text-[11px] font-semibold uppercase tracking-wider text-[#080B10] hover:bg-[#d4f98a]"
            >
              <FileSpreadsheet className="h-3.5 w-3.5" /> Shift Reports
            </Link>
            <Link
              to="/annotation-studio"
              className="vg-mono inline-flex items-center gap-1.5 border border-[#283340] bg-[#111820] px-3.5 py-2 text-[11px] uppercase tracking-wider text-[#F1F3F5] hover:border-[#C5F467]"
            >
              <PenTool className="h-3.5 w-3.5 text-[#C5F467]" /> Annotation Studio
            </Link>
          </>
        }
      />

      {summaryQ.isError && (
        <ErrorBanner
          message="Failed to load safety analytics summary."
          onRetry={() => summaryQ.refetch()}
        />
      )}

      {/* Safety KPI Strip */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <MetricTile
          label="Open Incidents"
          value={summary ? summary.violations_by_status.OPEN : '—'}
          sublabel="Requires officer triage"
          tone="critical"
          icon={<AlertOctagon className="h-4 w-4 text-[#EF4444]" />}
        />
        <MetricTile
          label="High / Critical (Recent)"
          value={queueQ.isLoading ? '—' : criticalCount}
          sublabel={`In latest ${queue.length} incident records`}
          tone="warning"
          icon={<HardHat className="h-4 w-4 text-[#F59E0B]" />}
        />
        <MetricTile
          label="Resolved Incidents"
          value={summary ? summary.violations_by_status.RESOLVED : '—'}
          sublabel={`Acknowledged: ${summary?.violations_by_status.ACKNOWLEDGED ?? '—'}`}
          tone="success"
          icon={<CheckCircle2 className="h-4 w-4 text-[#22C55E]" />}
        />
        <MetricTile
          label="Pending Annotations"
          value={annotationsQ.isLoading ? '—' : pendingReviews}
          sublabel="Awaiting human review in Studio"
          tone="lime"
          icon={<PenTool className="h-4 w-4 text-[#C5F467]" />}
        />
      </div>

      {/* Charts */}
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="border border-[#283340] bg-[#111820] p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="vg-display text-base font-semibold text-[#F1F3F5]">
              Incident Trend (24h)
            </h2>
            <span className="vg-mono text-[10px] uppercase text-[#A0A8B4]">Count by hour</span>
          </div>
          {trendsQ.isLoading ? (
            <SkeletonBlock className="h-56 w-full" />
          ) : (
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={trendData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#283340" />
                  <XAxis dataKey="time" stroke="#A0A8B4" fontSize={10} />
                  <YAxis stroke="#A0A8B4" fontSize={10} allowDecimals={false} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#080B10',
                      borderColor: '#283340',
                      fontSize: 12,
                    }}
                  />
                  <Bar dataKey="count" fill="#C5F467" />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="border border-[#283340] bg-[#111820] p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="vg-display text-base font-semibold text-[#F1F3F5]">
              Violation Category Distribution
            </h2>
            <span className="vg-mono text-[10px] uppercase text-[#A0A8B4]">Raw alerts (no compliance %)</span>
          </div>
          {summaryQ.isLoading ? (
            <SkeletonBlock className="h-56 w-full" />
          ) : (
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={classData} layout="vertical">
                  <CartesianGrid strokeDasharray="3 3" stroke="#283340" />
                  <XAxis type="number" stroke="#A0A8B4" fontSize={10} allowDecimals={false} />
                  <YAxis type="category" dataKey="name" stroke="#A0A8B4" fontSize={10} width={110} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#080B10',
                      borderColor: '#283340',
                      fontSize: 12,
                    }}
                  />
                  <Bar dataKey="count" fill="#EF4444" />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>

      {/* Investigation Queue + Safety Rules Overview */}
      <div className="grid gap-6 lg:grid-cols-12">
        <section className="border border-[#283340] bg-[#111820] p-5 space-y-4 lg:col-span-8">
          <div className="flex items-center justify-between">
            <h2 className="vg-display text-base font-semibold text-[#F1F3F5]">
              Prioritized Investigation Queue
            </h2>
            <Link
              to="/incidents"
              className="vg-mono inline-flex items-center gap-1 text-[10px] uppercase tracking-wider text-[#C5F467] hover:underline"
            >
              Open Incident Center <ArrowUpRight className="h-3 w-3" />
            </Link>
          </div>

          {queueQ.isLoading ? (
            <SkeletonBlock className="h-44 w-full" />
          ) : queue.length === 0 ? (
            <EmptyState
              title="Queue is clear"
              description="No recorded safety violations require investigation right now."
              actionLabel="Run Image Detection"
              actionTo="/detect"
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="vg-mono border-b border-[#283340] text-[10px] uppercase tracking-wider text-[#A0A8B4]">
                  <tr>
                    <th className="py-2 pr-3">Evidence</th>
                    <th className="py-2 pr-3">Class</th>
                    <th className="py-2 pr-3">Severity</th>
                    <th className="py-2 pr-3">Source</th>
                    <th className="py-2 pr-3">Status</th>
                    <th className="py-2 text-right">Conf</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#283340]/70 vg-mono">
                  {queue.map((v: any) => {
                    const thumb = getEvidenceUrl(v.evidence_image_path);
                    return (
                      <tr key={v.id} className="hover:bg-[#151C26]">
                        <td className="py-2 pr-3">
                          {thumb ? (
                            <img
                              src={thumb}
                              alt={`Evidence for ${v.violation_class}`}
                              className="h-8 w-12 border border-[#283340] object-cover"
                            />
                          ) : (
                            <span className="text-[10px] text-[#6B7685]">Demo</span>
                          )}
                        </td>
                        <td className="py-2 pr-3 text-[#F1F3F5]">{v.violation_class}</td>
                        <td className="py-2 pr-3">
                          <SeverityBadge severity={v.severity} />
                        </td>
                        <td className="py-2 pr-3 text-[#A0A8B4]">{v.source_id}</td>
                        <td className="py-2 pr-3">
                          <StatusBadge status={v.status} />
                        </td>
                        <td className="py-2 text-right text-[#F1F3F5]">
                          {(v.confidence * 100).toFixed(0)}%
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="border border-[#283340] bg-[#111820] p-5 space-y-4 lg:col-span-4">
          <div className="flex items-center justify-between">
            <h2 className="vg-display flex items-center gap-2 text-base font-semibold text-[#F1F3F5]">
              <Sliders className="h-4 w-4 text-[#C5F467]" /> Active Safety Rules
            </h2>
            <Link
              to="/rules"
              className="vg-mono text-[10px] uppercase tracking-wider text-[#C5F467] hover:underline"
            >
              Edit →
            </Link>
          </div>
          {rules.length === 0 ? (
            <EmptyState
              title="No camera rules configured"
              description="Define helmet, vest, and restricted-zone rules per camera."
              actionLabel="Configure Rules"
              actionTo="/rules"
            />
          ) : (
            <div className="space-y-2.5">
              {rules.slice(0, 5).map((r) => (
                <div key={r.rule_id} className="border border-[#283340] bg-[#080B10] p-3 text-xs">
                  <div className="flex items-center justify-between vg-mono">
                    <span className="text-[#F1F3F5]">{r.camera_id || r.rule_id}</span>
                    <SeverityBadge severity={r.severity} />
                  </div>
                  <div className="mt-1.5 flex flex-wrap gap-2 vg-mono text-[10px] text-[#A0A8B4]">
                    <span>Helmet: {r.helmet_required ? 'ON' : 'OFF'}</span>
                    <span>Vest: {r.vest_required ? 'ON' : 'OFF'}</span>
                    <span>Zones: {r.restricted_zone_enabled ? 'ON' : 'OFF'}</span>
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
