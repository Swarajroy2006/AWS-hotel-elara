import { cn } from '../../utils/cn.js';

const STATUS_STYLES = {
  CONFIRMED: 'border-emerald-300 bg-emerald-50 text-emerald-900',
  CHECKED_IN: 'border-sky-300 bg-sky-50 text-sky-900',
  CHECKED_OUT: 'border-slate-300 bg-slate-100 text-slate-900',
  COMPLETED: 'border-slate-300 bg-slate-100 text-slate-900',
  PENDING_PAYMENT: 'border-amber-300 bg-amber-50 text-amber-900',
  CANCELLED: 'border-red-300 bg-red-50 text-red-900',
  EXPIRED: 'border-stone-300 bg-stone-100 text-stone-700',
  REFUND_PENDING: 'border-purple-300 bg-purple-50 text-purple-900',
  REFUNDED: 'border-indigo-300 bg-indigo-50 text-indigo-900',
  PARTIALLY_REFUNDED: 'border-violet-300 bg-violet-50 text-violet-900',
  SIMULATED: 'border-emerald-300 bg-emerald-50 text-emerald-900',
  CAPTURED: 'border-emerald-300 bg-emerald-50 text-emerald-900',
  CREATED: 'border-amber-300 bg-amber-50 text-amber-900',
  FAILED: 'border-red-300 bg-red-50 text-red-900',
  ACTIVE: 'border-emerald-300 bg-emerald-50 text-emerald-900',
  SUSPENDED: 'border-amber-300 bg-amber-50 text-amber-900',
  DISABLED: 'border-red-300 bg-red-50 text-red-900',
  ARCHIVED: 'border-stone-300 bg-stone-100 text-stone-700',
  AVAILABLE: 'border-emerald-300 bg-emerald-50 text-emerald-900',
  HELD: 'border-amber-300 bg-amber-50 text-amber-900',
  RELEASED: 'border-stone-300 bg-stone-100 text-stone-700',
};

function StatusBadge({ status, className }) {
  const normalized = String(status || 'UNKNOWN').toUpperCase();
  const label = normalized.replaceAll('_', ' ');
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-sm border px-2 py-0.5 font-ui text-[10px] font-medium uppercase tracking-[0.1em]',
        STATUS_STYLES[normalized] || 'border-elara-forest/20 bg-elara-ivory text-elara-dark',
        className
      )}
    >
      {label}
    </span>
  );
}

export default StatusBadge;
