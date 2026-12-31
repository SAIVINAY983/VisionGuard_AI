import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, ArrowUpRight, RefreshCw } from 'lucide-react';

export function DashboardHeader({
  eyebrow,
  title,
  subtitle,
  actions,
}: {
  eyebrow: string;
  title: string;
  subtitle: string;
  actions?: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-4 border-b border-[#283340] pb-5 sm:flex-row sm:items-end sm:justify-between">
      <div className="space-y-1">
        <div className="vg-mono text-[10px] uppercase tracking-[0.18em] text-[#C5F467]">
          {eyebrow}
        </div>
        <h1 className="vg-display text-2xl font-semibold text-[#F1F3F5] sm:text-3xl">{title}</h1>
        <p className="text-xs text-[#A0A8B4] sm:text-sm">{subtitle}</p>
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2.5">{actions}</div>}
    </div>
  );
}

export function MetricTile({
  label,
  value,
  sublabel,
  tone = 'neutral',
  icon,
}: {
  label: string;
  value: string | number;
  sublabel?: string;
  tone?: 'lime' | 'success' | 'warning' | 'critical' | 'info' | 'neutral';
  icon?: ReactNode;
}) {
  const topBorder: Record<typeof tone, string> = {
    lime: 'border-t-[#C5F467]',
    success: 'border-t-[#22C55E]',
    warning: 'border-t-[#F59E0B]',
    critical: 'border-t-[#EF4444]',
    info: 'border-t-[#38BDF8]',
    neutral: 'border-t-[#283340]',
  };
  return (
    <div className={`border border-[#283340] border-t-2 ${topBorder[tone]} bg-[#111820] p-4`}>
      <div className="flex items-center justify-between vg-mono text-[10px] uppercase tracking-[0.14em] text-[#A0A8B4]">
        <span>{label}</span>
        {icon && <span className="text-[#A0A8B4]">{icon}</span>}
      </div>
      <div className="mt-2 vg-mono text-2xl font-semibold text-[#F1F3F5]">{value}</div>
      {sublabel && <div className="mt-1 text-xs text-[#A0A8B4]">{sublabel}</div>}
    </div>
  );
}

export function SkeletonBlock({ className = 'h-24 w-full' }: { className?: string }) {
  return <div className={`animate-pulse border border-[#283340] bg-[#151C26]/70 ${className}`} />;
}

export function ErrorBanner({
  message,
  onRetry,
}: {
  message: string;
  onRetry?: () => void;
}) {
  return (
    <div
      role="alert"
      className="flex flex-wrap items-center justify-between gap-3 border border-[#EF4444]/40 bg-[#EF4444]/10 px-4 py-3 text-xs text-[#EF4444]"
    >
      <span className="inline-flex items-center gap-2">
        <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
        {message}
      </span>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="vg-mono inline-flex items-center gap-1.5 border border-[#EF4444]/40 px-2.5 py-1 text-[10px] uppercase tracking-wider hover:bg-[#EF4444]/15"
        >
          <RefreshCw className="h-3 w-3" aria-hidden="true" /> Retry
        </button>
      )}
    </div>
  );
}

export function EmptyState({
  title,
  description,
  actionLabel,
  actionTo,
}: {
  title: string;
  description: string;
  actionLabel?: string;
  actionTo?: string;
}) {
  return (
    <div className="border border-dashed border-[#283340] bg-[#0B0F16] px-5 py-8 text-center">
      <div className="vg-display text-sm font-semibold text-[#F1F3F5]">{title}</div>
      <p className="mx-auto mt-1 max-w-md text-xs text-[#A0A8B4]">{description}</p>
      {actionLabel && actionTo && (
        <Link
          to={actionTo}
          className="vg-mono mt-4 inline-flex items-center gap-1.5 border border-[#283340] bg-[#111820] px-3 py-1.5 text-[10px] uppercase tracking-[0.12em] text-[#C5F467] hover:border-[#C5F467]"
        >
          {actionLabel} <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
        </Link>
      )}
    </div>
  );
}

export function SeverityBadge({ severity }: { severity?: string }) {
  const s = (severity || 'MEDIUM').toUpperCase();
  const style =
    s === 'CRITICAL'
      ? 'border-[#EF4444]/50 bg-[#EF4444]/15 text-[#EF4444]'
      : s === 'HIGH'
        ? 'border-[#F59E0B]/50 bg-[#F59E0B]/15 text-[#F59E0B]'
        : s === 'LOW'
          ? 'border-[#283340] bg-[#151C26] text-[#A0A8B4]'
          : 'border-[#38BDF8]/40 bg-[#38BDF8]/10 text-[#38BDF8]';
  return (
    <span
      className={`vg-mono inline-flex items-center border px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wider ${style}`}
    >
      {s}
    </span>
  );
}

export function ServicePill({
  label,
  state,
}: {
  label: string;
  state: 'UP' | 'DOWN' | 'UNKNOWN';
}) {
  const tone =
    state === 'UP'
      ? 'border-[#22C55E]/40 bg-[#22C55E]/10 text-[#22C55E]'
      : state === 'DOWN'
        ? 'border-[#EF4444]/40 bg-[#EF4444]/10 text-[#EF4444]'
        : 'border-[#283340] bg-[#151C26] text-[#A0A8B4]';
  const dot =
    state === 'UP' ? 'bg-[#22C55E]' : state === 'DOWN' ? 'bg-[#EF4444]' : 'bg-[#6B7685]';
  return (
    <span
      className={`vg-mono inline-flex items-center gap-1.5 border px-2.5 py-1 text-[10px] uppercase tracking-wider ${tone}`}
    >
      <span className={`h-1.5 w-1.5 ${dot}`} aria-hidden="true" />
      {label}: {state}
    </span>
  );
}
