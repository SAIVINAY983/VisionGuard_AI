import type { ViolationStatus } from '../types/api';

const STYLES: Record<ViolationStatus, string> = {
  OPEN: 'border-[#EF4444]/40 bg-[#EF4444]/10 text-[#EF4444]',
  ACKNOWLEDGED: 'border-[#F59E0B]/40 bg-[#F59E0B]/10 text-[#F59E0B]',
  RESOLVED: 'border-[#22C55E]/40 bg-[#22C55E]/10 text-[#22C55E]',
};

export function StatusBadge({ status }: { status: ViolationStatus }) {
  return (
    <span
      className={`vg-mono inline-flex items-center border px-2 py-0.5 text-[10px] font-medium uppercase tracking-wider ${STYLES[status]}`}
    >
      {status}
    </span>
  );
}
