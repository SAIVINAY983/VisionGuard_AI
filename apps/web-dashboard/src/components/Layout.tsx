import { useState } from 'react';
import { Link, NavLink, Outlet } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  BarChart3,
  BellRing,
  Camera,
  Cctv,
  Cpu,
  Gauge,
  LayoutDashboard,
  MapPin,
  Menu,
  Radio,
  ShieldCheck,
  Sliders,
  Video,
  X,
} from 'lucide-react';
import { useViolationsSocket } from '../hooks/useViolationsSocket';

const NAV_ITEMS = [
  { to: '/dashboard', label: 'Operations', icon: LayoutDashboard },
  { to: '/live-monitoring', label: 'Live Monitoring', icon: Radio },
  { to: '/cameras', label: 'Cameras', icon: Cctv },
  { to: '/zones', label: 'Restricted Zones', icon: MapPin },
  { to: '/rules', label: 'Safety Rules', icon: Sliders },
  { to: '/incidents', label: 'Incident Center', icon: BellRing },
  { to: '/telemetry', label: 'Live Telemetry', icon: Gauge },
  { to: '/detect', label: 'Detection Studio', icon: Camera },
  { to: '/video', label: 'Video Analysis', icon: Video },
  { to: '/violations', label: 'Violations', icon: AlertTriangle },
  { to: '/analytics', label: 'Analytics', icon: BarChart3 },
  { to: '/model-insights', label: 'Model Insights', icon: Cpu },
  { to: '/health', label: 'System Health', icon: Activity },
];

export function Layout() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const { connected, lastEvent } = useViolationsSocket();

  return (
    <div className="min-h-screen bg-[#0B1120] text-slate-100 flex flex-col lg:flex-row">
      {/* Mobile Header */}
      <header className="lg:hidden flex items-center justify-between px-4 py-3 bg-[#111C2E] border-b border-slate-800">
        <Link to="/" className="flex items-center gap-2 font-semibold text-slate-100">
          <ShieldCheck className="w-5 h-5 text-[#38BDF8]" />
          <span>VisionGuard AI</span>
        </Link>
        <div className="flex items-center gap-3">
          <span
            className={`inline-flex items-center gap-1.5 text-xs font-mono-num ${
              connected ? 'text-[#22C55E]' : 'text-slate-400'
            }`}
          >
            <span
              className={`w-2 h-2 rounded-full ${connected ? 'bg-[#22C55E]' : 'bg-slate-500'}`}
            />
            WS
          </span>
          <button
            type="button"
            onClick={() => setMobileOpen(!mobileOpen)}
            aria-label="Toggle navigation"
            className="p-1.5 rounded border border-slate-700 text-slate-300"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </header>

      {/* Sidebar */}
      <aside
        className={`${
          mobileOpen ? 'block' : 'hidden'
        } lg:block w-full lg:w-64 shrink-0 bg-[#111C2E] border-b lg:border-b-0 lg:border-r border-slate-800 flex flex-col`}
      >
        <div className="hidden lg:flex items-center gap-2.5 px-5 py-4 border-b border-slate-800">
          <ShieldCheck className="w-6 h-6 text-[#38BDF8]" />
          <div>
            <Link to="/" className="font-semibold text-slate-100 tracking-tight block">
              VisionGuard AI
            </Link>
            <span className="text-[11px] font-mono-num text-slate-400">SAFETY COMMAND</span>
          </div>
        </div>

        <nav className="p-3 space-y-1 flex-1">
          {NAV_ITEMS.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              onClick={() => setMobileOpen(false)}
              className={({ isActive }) =>
                `flex items-center gap-3 px-3 py-2 rounded-md text-sm font-medium transition-colors ${
                  isActive
                    ? 'bg-[#38BDF8]/15 text-[#38BDF8] border border-[#38BDF8]/30'
                    : 'text-slate-300 hover:bg-slate-800/60 hover:text-white border border-transparent'
                }`
              }
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span>{label}</span>
            </NavLink>
          ))}
        </nav>

        <div className="p-4 border-t border-slate-800 text-xs space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="text-slate-400">WebSocket</span>
            <span
              className={`inline-flex items-center gap-1.5 font-mono-num ${
                connected ? 'text-[#22C55E]' : 'text-[#F59E0B]'
              }`}
            >
              <span
                className={`w-2 h-2 rounded-full ${connected ? 'bg-[#22C55E]' : 'bg-[#F59E0B]'}`}
              />
              {connected ? 'LIVE' : 'CONNECTING'}
            </span>
          </div>
          {lastEvent && (
            <div className="text-[11px] text-slate-400 truncate font-mono-num">
              Last: {lastEvent.violation_class} ({lastEvent.source_id})
            </div>
          )}
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 min-w-0 p-4 md:p-6 lg:p-8 max-w-7xl w-full mx-auto">
        <Outlet context={{ wsConnected: connected }} />
      </main>
    </div>
  );
}
