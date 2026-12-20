import { CheckCircle2, Clock, CircleDot } from 'lucide-react';
import { SettlementStatus } from '../types/paytamil';

export function StatusText({ status }: { status: SettlementStatus }) {
  if (status === 'Paid') {
    return (
      <span className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[#16A34A] whitespace-nowrap">
        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
        <span>Paid</span>
      </span>
    );
  }
  if (status === 'Partial') {
    return (
      <span className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[#D97706] whitespace-nowrap">
        <CircleDot className="w-3.5 h-3.5 shrink-0" />
        <span>Partial</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[#64748B] whitespace-nowrap">
      <Clock className="w-3.5 h-3.5 shrink-0" />
      <span>Pending</span>
    </span>
  );
}
