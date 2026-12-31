import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import {
  Activity,
  ArrowUpRight,
  Cctv,
  Cpu,
  Database,
  ScrollText,
  Settings,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { fetchSystemStatus, gatewayApi } from '../../lib/api';
import {
  DashboardHeader,
  EmptyState,
  ErrorBanner,
  MetricTile,
  ServicePill,
  SkeletonBlock,
} from './SharedDashboardComponents';

export function AdminDashboard() {
  const sysQ = useQuery({ queryKey: ['system-status'], queryFn: fetchSystemStatus, refetchInterval: 10000 });
  const profilesQ = useQuery({
    queryKey: ['model-profiles'],
    queryFn: async () => (await gatewayApi.get('/models/profiles')).data,
  });
  const usersQ = useQuery({
    queryKey: ['admin-users'],
    queryFn: async () => (await gatewayApi.get('/users')).data,
  });
  const camerasQ = useQuery({
    queryKey: ['cameras'],
    queryFn: async () => (await gatewayApi.get('/cameras')).data,
  });
  const telemetryQ = useQuery({
    queryKey: ['telemetry'],
    queryFn: async () => (await gatewayApi.get('/telemetry')).data,
    refetchInterval: 10000,
  });
  const auditQ = useQuery({
    queryKey: ['admin-audit-preview'],
    queryFn: async () => (await gatewayApi.get('/audit-logs', { params: { limit: 6 } })).data,
  });

  const cameras: any[] = Array.isArray(camerasQ.data) ? camerasQ.data : [];
  const activeCameras = cameras.filter((c) => c.connection_status === 'RUNNING' || c.enabled).length;
  const users: any[] = Array.isArray(usersQ.data) ? usersQ.data : [];
  const roleCounts = users.reduce<Record<string, number>>((acc, u) => {
    acc[u.role] = (acc[u.role] || 0) + 1;
    return acc;
  }, {});
  const auditRows: any[] = Array.isArray(auditQ.data) ? auditQ.data : [];

  const dbState = sysQ.data?.database?.connected ? 'UP' : sysQ.isError ? 'DOWN' : 'UNKNOWN';
  const kafkaState = sysQ.data?.kafka?.connected ? 'UP' : sysQ.isError ? 'DOWN' : 'UNKNOWN';
  const infState = sysQ.data?.inference_service?.status === 'ok' ? 'UP' : sysQ.isError ? 'DOWN' : 'UNKNOWN';

  return (
    <div className="space-y-6">
      <DashboardHeader
        eyebrow="Administration Command Center"
        title="Infrastructure, Models & Governance"
        subtitle="System-wide health, RBAC users, active ONNX model profile, and append-only audit trail"
        actions={
          <>
            <ServicePill label="PG" state={dbState} />
            <ServicePill label="KAFKA" state={kafkaState} />
            <ServicePill label="INFERENCE" state={infState} />
          </>
        }
      />

      {sysQ.isError && (
        <ErrorBanner
          message="Unable to retrieve system status from API gateway."
          onRetry={() => sysQ.refetch()}
        />
      )}

      {/* Asymmetric Top Infrastructure Band */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <MetricTile
          label="Registered Cameras"
          value={camerasQ.isLoading ? '—' : cameras.length}
          sublabel={`${activeCameras} enabled / running`}
          tone="info"
          icon={<Cctv className="h-4 w-4" />}
        />
        <MetricTile
          label="Users & Roles"
          value={usersQ.isLoading ? '—' : users.length}
          sublabel={`ADM ${roleCounts.ADMIN || 0} · OFF ${roleCounts.SAFETY_OFFICER || 0} · OP ${roleCounts.OPERATOR || 0}`}
          tone="lime"
          icon={<Users className="h-4 w-4" />}
        />
        <MetricTile
          label="Active Model Profile"
          value={profilesQ.data?.active_profile ? String(profilesQ.data.active_profile).toUpperCase() : '—'}
          sublabel={profilesQ.data?.active_model || 'Loading manifest...'}
          tone="success"
          icon={<Cpu className="h-4 w-4" />}
        />
        <MetricTile
          label="Kafka DLQ / Processed"
          value={sysQ.data?.kafka ? sysQ.data.kafka.processed_count : '—'}
          sublabel={`DLQ count: ${sysQ.data?.kafka?.dlq_count ?? '—'}`}
          tone={(sysQ.data?.kafka?.dlq_count ?? 0) > 0 ? 'warning' : 'neutral'}
          icon={<Database className="h-4 w-4" />}
        />
      </div>

      {/* Main Split: Service Health + Quick Actions vs. Telemetry & Storage */}
      <div className="grid gap-6 lg:grid-cols-12">
        <section className="space-y-4 border border-[#283340] bg-[#111820] p-5 lg:col-span-7">
          <div className="flex items-center justify-between">
            <h2 className="vg-display flex items-center gap-2 text-base font-semibold text-[#F1F3F5]">
              <Activity className="h-4 w-4 text-[#C5F467]" /> Service &amp; Runtime Telemetry
            </h2>
            <Link
              to="/health"
              className="vg-mono inline-flex items-center gap-1 text-[10px] uppercase tracking-wider text-[#C5F467] hover:underline"
            >
              System Health <ArrowUpRight className="h-3 w-3" />
            </Link>
          </div>

          {telemetryQ.isLoading ? (
            <SkeletonBlock className="h-32 w-full" />
          ) : (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              <div
                className="border border-[#283340] bg-[#080B10] p-3"
                title="FastAPI inference process CPU utilization (container cgroup / psutil)"
              >
                <div className="vg-mono text-[10px] uppercase text-[#A0A8B4]">Process CPU</div>
                <div className="vg-mono mt-1 text-lg font-semibold text-[#F1F3F5]">
                  {telemetryQ.data?.process_cpu_percent !== undefined
                    ? `${telemetryQ.data.process_cpu_percent}%`
                    : 'Unavailable'}
                </div>
                {telemetryQ.data?.system_cpu_percent !== undefined && (
                  <div className="vg-mono text-[9px] text-[#6B7685]">
                    Container host: {telemetryQ.data.system_cpu_percent}%
                  </div>
                )}
              </div>
              <div
                className="border border-[#283340] bg-[#080B10] p-3"
                title="FastAPI inference process resident memory (RSS)"
              >
                <div className="vg-mono text-[10px] uppercase text-[#A0A8B4]">Process RSS</div>
                <div className="vg-mono mt-1 text-lg font-semibold text-[#F1F3F5]">
                  {telemetryQ.data?.process_memory_mb !== undefined
                    ? `${telemetryQ.data.process_memory_mb} MB`
                    : 'Unavailable'}
                </div>
                {telemetryQ.data?.system_memory_used_percent !== undefined && (
                  <div className="vg-mono text-[9px] text-[#6B7685]">
                    System RAM: {telemetryQ.data.system_memory_used_percent}%
                  </div>
                )}
              </div>
              <div
                className="border border-[#283340] bg-[#080B10] p-3"
                title="FastAPI inference service uptime since process start"
              >
                <div className="vg-mono text-[10px] uppercase text-[#A0A8B4]">Service Uptime</div>
                <div className="vg-mono mt-1 text-lg font-semibold text-[#F1F3F5]">
                  {telemetryQ.data?.uptime_seconds !== undefined
                    ? `${Math.floor(telemetryQ.data.uptime_seconds / 60)}m ${Math.floor(telemetryQ.data.uptime_seconds % 60)}s`
                    : 'Unavailable'}
                </div>
              </div>
              <div
                className="border border-[#283340] bg-[#080B10] p-3"
                title="Active anonymous ByteTrack IDs across running streams"
              >
                <div className="vg-mono text-[10px] uppercase text-[#A0A8B4]">Active Tracks</div>
                <div className="vg-mono mt-1 text-lg font-semibold text-[#F1F3F5]">
                  {telemetryQ.data?.total_active_tracks ?? '—'}
                </div>
              </div>
              <div className="border border-[#283340] bg-[#080B10] p-3">
                <div className="vg-mono text-[10px] uppercase text-[#A0A8B4]">Evidence Policy</div>
                <div className="vg-mono mt-1 text-sm font-semibold text-[#F1F3F5]">256 MB / 24h</div>
              </div>
              <div className="border border-[#283340] bg-[#080B10] p-3">
                <div className="vg-mono text-[10px] uppercase text-[#A0A8B4]">Model Warm-up</div>
                <div className="vg-mono mt-1 text-lg font-semibold text-[#C5F467]">
                  {profilesQ.data?.last_warmup_ms ? `${profilesQ.data.last_warmup_ms} ms` : '—'}
                </div>
              </div>
            </div>
          )}
        </section>

        {/* Administrative Quick Actions */}
        <section className="space-y-4 border border-[#283340] bg-[#111820] p-5 lg:col-span-5">
          <h2 className="vg-display flex items-center gap-2 text-base font-semibold text-[#F1F3F5]">
            <ShieldCheck className="h-4 w-4 text-[#C5F467]" /> Quick Actions
          </h2>
          <div className="grid gap-2.5">
            {[
              { to: '/settings', icon: Settings, label: 'Model Profile Switch & Rollback', sub: 'Performance / Balanced / Accuracy' },
              { to: '/users', icon: Users, label: 'Manage Users & RBAC', sub: 'Provision ADMIN, OFFICER, OPERATOR accounts' },
              { to: '/cameras', icon: Cctv, label: 'Camera Registry', sub: 'Register RTSP, webcam, or simulated sources' },
              { to: '/audit-logs', icon: ScrollText, label: 'Audit Logs', sub: 'Inspect append-only governance records' },
            ].map(({ to, icon: Icon, label, sub }) => (
              <Link
                key={to}
                to={to}
                className="flex items-center justify-between border border-[#283340] bg-[#080B10] p-3 transition-colors hover:border-[#C5F467]"
              >
                <div className="flex items-center gap-3">
                  <Icon className="h-4 w-4 text-[#C5F467]" />
                  <div>
                    <div className="text-xs font-medium text-[#F1F3F5]">{label}</div>
                    <div className="text-[11px] text-[#A0A8B4]">{sub}</div>
                  </div>
                </div>
                <ArrowUpRight className="h-4 w-4 text-[#A0A8B4]" />
              </Link>
            ))}
          </div>
        </section>
      </div>

      {/* Audit Log Preview */}
      <section className="border border-[#283340] bg-[#111820] p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="vg-display text-base font-semibold text-[#F1F3F5]">
            Recent Administrative Activity (Audit Trail)
          </h2>
          <Link
            to="/audit-logs"
            className="vg-mono text-[10px] uppercase tracking-wider text-[#C5F467] hover:underline"
          >
            Full Audit Log →
          </Link>
        </div>

        {auditQ.isLoading ? (
          <SkeletonBlock className="h-40 w-full" />
        ) : auditRows.length === 0 ? (
          <EmptyState
            title="No administrative events yet"
            description="Model switches, user creation, and demo resets are automatically recorded here."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="vg-mono border-b border-[#283340] text-[10px] uppercase tracking-wider text-[#A0A8B4]">
                <tr>
                  <th className="py-2 pr-4">Action</th>
                  <th className="py-2 pr-4">Actor</th>
                  <th className="py-2 pr-4">Role</th>
                  <th className="py-2 pr-4">Resource</th>
                  <th className="py-2 text-right">Timestamp</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#283340]/70 vg-mono">
                {auditRows.map((row) => (
                  <tr key={row.id} className="hover:bg-[#151C26]">
                    <td className="py-2.5 pr-4 text-[#C5F467]">{row.action}</td>
                    <td className="py-2.5 pr-4 text-[#F1F3F5]">{row.user_email}</td>
                    <td className="py-2.5 pr-4 text-[#A0A8B4]">{row.user_role}</td>
                    <td className="py-2.5 pr-4 text-[#A0A8B4]">{row.resource}</td>
                    <td className="py-2.5 text-right text-[#A0A8B4]">
                      {new Date(row.created_at).toLocaleString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
