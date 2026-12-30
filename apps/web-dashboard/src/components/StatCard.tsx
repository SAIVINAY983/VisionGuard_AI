import type { ReactNode } from 'react';

interface StatCardProps {
  label: string;
  value: string | number;
  sublabel?: string;
  accent?: 'primary' | 'success' | 'warning' | 'danger' | 'neutral';
  icon?: ReactNode;
}

const ACCENT_BORDER: Record<NonNullable<StatCardProps['accent']>, string> = {
  primary: 'border-l-[#38BDF8]',
  success: 'border-l-[#22C55E]',
  warning: 'border-l-[#F59E0B]',
  danger: 'border-l-[#EF4444]',
  neutral: 'border-l-slate-600',
};

export function StatCard({
  label,
  value,
  sublabel,
  accent = 'neutral',
  icon,
}: StatCardProps) {
  return (
    <div
      className={`bg-[#111C2E] border border-slate-800 border-l-4 ${ACCENT_BORDER[accent]} rounded-lg p-4`}
    >
      <div className="flex items-center justify-between text-xs uppercase tracking-wider text-slate-400">
        <span>{label}</span>
        {icon && <span className="text-slate-400">{icon}</span>}
      </div>
      <div className="mt-2 text-2xl font-semibold font-mono-num text-slate-100">{value}</div>
      {sublabel && <div className="mt-1 text-xs text-slate-400">{sublabel}</div>}
    </div>
  );
}
