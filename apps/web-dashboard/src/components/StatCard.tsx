import type { ReactNode } from 'react';

interface StatCardProps {
  label: string;
  value: string | number;
  sublabel?: string;
  accent?: 'primary' | 'success' | 'warning' | 'danger' | 'neutral' | 'info';
  icon?: ReactNode;
}

const ACCENT_BORDER: Record<NonNullable<StatCardProps['accent']>, string> = {
  primary: 'border-t-[#C5F467]',
  success: 'border-t-[#22C55E]',
  warning: 'border-t-[#F59E0B]',
  danger: 'border-t-[#EF4444]',
  info: 'border-t-[#38BDF8]',
  neutral: 'border-t-[#283340]',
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
      className={`border border-[#283340] border-t-2 ${ACCENT_BORDER[accent]} bg-[#111820] p-4`}
    >
      <div className="flex items-center justify-between vg-mono text-[10px] uppercase tracking-[0.14em] text-[#A0A8B4]">
        <span>{label}</span>
        {icon && <span className="text-[#A0A8B4]">{icon}</span>}
      </div>
      <div className="mt-2 vg-mono text-2xl font-semibold text-[#F1F3F5]">{value}</div>
      {sublabel && <div className="mt-1 text-xs text-[#A0A8B4]">{sublabel}</div>}
    </div>
  );
}
