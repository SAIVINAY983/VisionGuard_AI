import { useEffect, useMemo, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  Activity,
  AlertTriangle,
  BarChart3,
  Bell,
  BellRing,
  Camera,
  Cctv,
  ChevronRight,
  Cpu,
  FileSpreadsheet,
  Flame,
  Gauge,
  LayoutDashboard,
  LogOut,
  MapPin,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  PenTool,
  Radio,
  ScrollText,
  Settings,
  Sliders,
  Users,
  Video,
  X,
} from 'lucide-react';
import { useViolationsSocket } from '../hooks/useViolationsSocket';
import { useAuth, type AuthUser } from '../context/AuthContext';
import { fetchViolations } from '../lib/api';
import { StatusBadge } from './StatusBadge';

type Role = AuthUser['role'];

interface NavEntry {
  to: string;
  label: string;
  icon: typeof LayoutDashboard;
  roles: Role[];
}

interface NavGroup {
  title: string;
  items: NavEntry[];
}

const ALL_ROLES: Role[] = ['ADMIN', 'SAFETY_OFFICER', 'OPERATOR'];

export const NAV_GROUPS: NavGroup[] = [
  {
    title: 'Operations',
    items: [
      { to: '/dashboard', label: 'Command Center', icon: LayoutDashboard, roles: ALL_ROLES },
      { to: '/live-monitoring', label: 'Live Monitoring', icon: Radio, roles: ALL_ROLES },
      { to: '/detect', label: 'Image Detection', icon: Camera, roles: ALL_ROLES },
      { to: '/video', label: 'Video Analysis', icon: Video, roles: ALL_ROLES },
      { to: '/cameras', label: 'Cameras', icon: Cctv, roles: ALL_ROLES },
    ],
  },
  {
    title: 'Safety Intelligence',
    items: [
      { to: '/incidents', label: 'Incident Center', icon: BellRing, roles: ALL_ROLES },
      { to: '/violations', label: 'Violations Log', icon: AlertTriangle, roles: ALL_ROLES },
      { to: '/zones', label: 'Restricted Zones', icon: MapPin, roles: ['ADMIN', 'SAFETY_OFFICER'] },
      { to: '/rules', label: 'Safety Rules', icon: Sliders, roles: ['ADMIN', 'SAFETY_OFFICER'] },
      { to: '/reports', label: 'Shift Reports', icon: FileSpreadsheet, roles: ['ADMIN', 'SAFETY_OFFICER'] },
    ],
  },
  {
    title: 'AI & Analytics',
    items: [
      { to: '/analytics', label: 'Analytics', icon: BarChart3, roles: ['ADMIN', 'SAFETY_OFFICER'] },
      { to: '/annotation-studio', label: 'Annotation Studio', icon: PenTool, roles: ['ADMIN', 'SAFETY_OFFICER'] },
      { to: '/heatmaps', label: 'Heatmaps', icon: Flame, roles: ['ADMIN', 'SAFETY_OFFICER'] },
      { to: '/model-insights', label: 'Model Insights', icon: Cpu, roles: ALL_ROLES },
      { to: '/telemetry', label: 'Live Telemetry', icon: Gauge, roles: ALL_ROLES },
    ],
  },
  {
    title: 'Administration',
    items: [
      { to: '/health', label: 'System Health', icon: Activity, roles: ['ADMIN'] },
      { to: '/users', label: 'Users & RBAC', icon: Users, roles: ['ADMIN'] },
      { to: '/audit-logs', label: 'Audit Logs', icon: ScrollText, roles: ['ADMIN', 'SAFETY_OFFICER'] },
      { to: '/settings', label: 'Settings & Models', icon: Settings, roles: ['ADMIN'] },
    ],
  },
];

export function Layout() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const { connected, lastEvent } = useViolationsSocket();
  const { user, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
    navigate('/login', { replace: true });
  };

  const effectiveRole: Role = user?.role || 'OPERATOR';

  const visibleGroups = useMemo(
    () =>
      NAV_GROUPS.map((g) => ({
        ...g,
        items: g.items.filter((i) => i.roles.includes(effectiveRole)),
      })).filter((g) => g.items.length > 0),
    [effectiveRole],
  );

  const breadcrumb = useMemo(() => {
    for (const g of NAV_GROUPS) {
      const hit = g.items.find((i) => i.to === location.pathname);
      if (hit) return { group: g.title, page: hit.label };
    }
    return { group: 'Workspace', page: 'Overview' };
  }, [location.pathname]);

  const recentNotifsQ = useQuery({
    queryKey: ['violations', 'notifications'],
    queryFn: () => fetchViolations({ limit: 5 }),
    refetchInterval: 30000,
    enabled: Boolean(notifOpen),
  });

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setNotifOpen(false);
        setMobileOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const initials = user?.name
    ? user.name
        .split(' ')
        .map((n) => n[0])
        .slice(0, 2)
        .join('')
        .toUpperCase()
    : 'VG';

  return (
    <div className="flex min-h-screen flex-col bg-[#080B10] text-[#F1F3F5] lg:flex-row">
      {/* Mobile / Tablet Header */}
      <header className="sticky top-0 z-40 flex items-center justify-between border-b border-[#283340] bg-[#111820] px-4 py-3 lg:hidden">
        <Link to="/" className="inline-flex items-center gap-2 font-semibold text-[#F1F3F5]">
          <span className="inline-flex h-6 w-6 items-center justify-center border border-[#C5F467] bg-[#080B10] vg-mono text-[10px] font-bold text-[#C5F467]">
            VG
          </span>
          <span className="vg-display text-sm tracking-tight">VisionGuard AI</span>
        </Link>
        <div className="flex items-center gap-3">
          <span
            className={`vg-mono inline-flex items-center gap-1.5 text-[10px] uppercase tracking-wider ${
              connected ? 'text-[#22C55E]' : 'text-[#F59E0B]'
            }`}
          >
            <span
              className={`h-1.5 w-1.5 ${connected ? 'bg-[#22C55E]' : 'bg-[#F59E0B]'}`}
              aria-hidden="true"
            />
            WS
          </span>
          <button
            type="button"
            onClick={() => setMobileOpen((v) => !v)}
            aria-label="Toggle navigation"
            aria-expanded={mobileOpen}
            className="inline-flex h-9 w-9 items-center justify-center border border-[#283340] text-[#F1F3F5] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#C5F467]"
          >
            {mobileOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
          </button>
        </div>
      </header>

      {/* Sidebar (Desktop collapsible + Mobile drawer) */}
      <aside
        className={`${
          mobileOpen ? 'flex' : 'hidden'
        } ${
          collapsed ? 'lg:w-[68px]' : 'lg:w-64'
        } shrink-0 flex-col border-b border-[#283340] bg-[#111820] transition-[width] duration-200 lg:sticky lg:top-0 lg:flex lg:h-screen lg:border-b-0 lg:border-r`}
      >
        {/* Workspace Identity */}
        <div className="hidden h-14 items-center justify-between border-b border-[#283340] px-4 lg:flex">
          <Link
            to="/"
            className="flex min-w-0 items-center gap-2.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#C5F467]"
            title="VisionGuard AI Home"
          >
            <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center border border-[#C5F467] bg-[#080B10] vg-mono text-[10px] font-bold text-[#C5F467]">
              VG
            </span>
            {!collapsed && (
              <div className="min-w-0 leading-tight">
                <div className="vg-display truncate text-sm font-semibold text-[#F1F3F5]">
                  VISION<span className="text-[#C5F467]">GUARD</span>
                </div>
                <div className="vg-mono text-[9px] uppercase tracking-[0.16em] text-[#A0A8B4]">
                  Operations Suite
                </div>
              </div>
            )}
          </Link>
          <button
            type="button"
            onClick={() => setCollapsed((v) => !v)}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="inline-flex h-7 w-7 shrink-0 items-center justify-center border border-transparent text-[#A0A8B4] hover:border-[#283340] hover:text-[#F1F3F5] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#C5F467]"
          >
            {collapsed ? (
              <PanelLeftOpen className="h-4 w-4" />
            ) : (
              <PanelLeftClose className="h-4 w-4" />
            )}
          </button>
        </div>

        {/* Grouped Navigation */}
        <nav
          aria-label="Operations navigation"
          className="flex-1 space-y-5 overflow-y-auto px-3 py-4"
        >
          {visibleGroups.map((group) => (
            <div key={group.title} className="space-y-1">
              {!collapsed && (
                <div className="vg-mono px-2.5 pb-1 text-[9px] font-medium uppercase tracking-[0.18em] text-[#6B7685]">
                  {group.title}
                </div>
              )}
              {group.items.map(({ to, label, icon: Icon }) => (
                <NavLink
                  key={to}
                  to={to}
                  onClick={() => setMobileOpen(false)}
                  title={collapsed ? label : undefined}
                  className={({ isActive }) =>
                    `group flex items-center gap-3 border px-2.5 py-2 text-[13px] transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#C5F467] ${
                      collapsed ? 'justify-center' : ''
                    } ${
                      isActive
                        ? 'border-[#C5F467]/40 bg-[#C5F467]/10 font-medium text-[#C5F467]'
                        : 'border-transparent text-[#A0A8B4] hover:bg-[#151C26] hover:text-[#F1F3F5]'
                    }`
                  }
                >
                  <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                  {!collapsed && <span className="truncate">{label}</span>}
                </NavLink>
              ))}
            </div>
          ))}
        </nav>

        {/* Bottom User / Role Card */}
        <div className="border-t border-[#283340] p-3">
          {user ? (
            <div className={`flex items-center gap-2.5 ${collapsed ? 'justify-center' : ''}`}>
              <span
                title={`${user.name} (${user.role})`}
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center border border-[#283340] bg-[#080B10] vg-mono text-[11px] font-semibold text-[#C5F467]"
              >
                {initials}
              </span>
              {!collapsed && (
                <div className="min-w-0 flex-1 leading-tight">
                  <div className="truncate text-xs font-medium text-[#F1F3F5]">{user.name}</div>
                  <div className="vg-mono truncate text-[10px] text-[#C5F467]">{user.role}</div>
                </div>
              )}
              {!collapsed && (
                <button
                  type="button"
                  onClick={handleLogout}
                  aria-label="Sign out"
                  title="Sign out"
                  className="inline-flex h-8 w-8 shrink-0 items-center justify-center border border-transparent text-[#A0A8B4] hover:border-[#283340] hover:text-[#EF4444] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#C5F467]"
                >
                  <LogOut className="h-4 w-4" />
                </button>
              )}
            </div>
          ) : (
            <Link
              to="/login"
              title="Sign in"
              className="vg-mono flex items-center justify-center border border-[#283340] bg-[#080B10] py-2 text-[10px] uppercase tracking-[0.14em] text-[#C5F467] hover:border-[#C5F467]"
            >
              {collapsed ? '→' : 'Sign In (RBAC) →'}
            </Link>
          )}
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Desktop Topbar: Breadcrumbs, WS Status, Notifications */}
        <div className="sticky top-0 z-30 hidden h-14 items-center justify-between border-b border-[#283340] bg-[#080B10]/95 px-6 backdrop-blur-sm lg:flex">
          <div className="vg-mono flex items-center gap-2 text-[11px] uppercase tracking-[0.14em] text-[#A0A8B4]">
            <span>{breadcrumb.group}</span>
            <ChevronRight className="h-3.5 w-3.5 text-[#6B7685]" aria-hidden="true" />
            <span className="text-[#F1F3F5]">{breadcrumb.page}</span>
          </div>

          <div className="flex items-center gap-3">
            <span
              className={`vg-mono inline-flex items-center gap-1.5 border px-2.5 py-1 text-[10px] uppercase tracking-wider ${
                connected
                  ? 'border-[#22C55E]/40 bg-[#22C55E]/10 text-[#22C55E]'
                  : 'border-[#F59E0B]/40 bg-[#F59E0B]/10 text-[#F59E0B]'
              }`}
            >
              <span
                className={`h-1.5 w-1.5 ${connected ? 'bg-[#22C55E]' : 'bg-[#F59E0B]'}`}
                aria-hidden="true"
              />
              WebSocket {connected ? 'LIVE' : 'CONNECTING'}
            </span>

            {/* Notification Popover */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setNotifOpen((v) => !v)}
                aria-label="Toggle notifications"
                aria-expanded={notifOpen}
                className="relative inline-flex h-8 w-8 items-center justify-center border border-[#283340] bg-[#111820] text-[#A0A8B4] hover:border-[#C5F467] hover:text-[#F1F3F5] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#C5F467]"
              >
                <Bell className="h-4 w-4" />
                {lastEvent && (
                  <span
                    aria-hidden="true"
                    className="absolute right-1.5 top-1.5 h-1.5 w-1.5 bg-[#EF4444]"
                  />
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 border border-[#283340] bg-[#111820] shadow-xl">
                  <div className="flex items-center justify-between border-b border-[#283340] px-4 py-2.5">
                    <span className="vg-mono text-[10px] uppercase tracking-[0.14em] text-[#F1F3F5]">
                      Recent Alerts
                    </span>
                    <Link
                      to="/incidents"
                      onClick={() => setNotifOpen(false)}
                      className="vg-mono text-[10px] text-[#C5F467] hover:underline"
                    >
                      View all →
                    </Link>
                  </div>
                  <div className="max-h-72 divide-y divide-[#283340] overflow-y-auto">
                    {recentNotifsQ.isLoading && (
                      <div className="p-4 text-xs text-[#A0A8B4]">Loading alerts...</div>
                    )}
                    {!recentNotifsQ.isLoading &&
                      (recentNotifsQ.data?.data || []).length === 0 && (
                        <div className="p-4 text-xs text-[#A0A8B4]">No recent alerts found.</div>
                      )}
                    {(recentNotifsQ.data?.data || []).map((v) => (
                      <div key={v.id} className="space-y-1 px-4 py-3 text-xs">
                        <div className="flex items-center justify-between gap-2">
                          <span className="vg-mono font-medium text-[#F1F3F5]">
                            {v.violation_class}
                          </span>
                          <StatusBadge status={v.status} />
                        </div>
                        <div className="vg-mono text-[10px] text-[#A0A8B4]">
                          {v.source_id} • {(v.confidence * 100).toFixed(0)}%
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {user && (
              <span className="vg-mono border border-[#283340] bg-[#151C26] px-2.5 py-1 text-[10px] uppercase tracking-wider text-[#C5F467]">
                {user.role}
              </span>
            )}
          </div>
        </div>

        <main className="min-w-0 flex-1 overflow-x-hidden p-4 sm:p-6 lg:p-8">
          <Outlet context={{ wsConnected: connected }} />
        </main>
      </div>
    </div>
  );
}
