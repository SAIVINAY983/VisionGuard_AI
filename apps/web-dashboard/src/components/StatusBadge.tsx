import type { ViolationStatus } from '../types/api';

const STYLES: Record<ViolationStatus, string> = {
  OPEN: 'bg-red-500/15 text-[#EF4444] border-red-500/30',
  ACKNOWLEDGED: 'bg-amber-500/15 text-[#F59E0B] border-amber-500/30',
  RESOLVED: 'bg-emerald-500/15 text-[#22C55E] border-emerald-500/30',
};

export function StatusBadge({ status }: { status: ViolationStatus }) {
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-mono-num font-medium border ${STYLES[status]}`}
    >
      {status}
    </span>
  );
}
