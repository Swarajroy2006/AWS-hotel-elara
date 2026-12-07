import { InfoIcon } from '@phosphor-icons/react';
import { cn } from '../../utils/cn.js';

/**
 * Subtle architectural notice banner used to communicate Phase 1 UI boundaries
 * without overpromising live backend persistence.
 */
export function StatusBanner({ title, children, variant = 'ivory', className = '' }) {
  const styles =
    variant === 'dark'
      ? 'border-elara-gold/35 bg-elara-forest/40 text-elara-ivory'
      : variant === 'success'
        ? 'border-emerald-700/20 bg-emerald-50 text-emerald-950'
        : variant === 'error'
          ? 'border-red-700/20 bg-red-50 text-red-950'
          : 'border-elara-forest/20 bg-elara-cream/80 text-elara-charcoal';

  return (
    <div
      role={variant === 'error' ? 'alert' : 'status'}
      aria-live={variant === 'error' ? undefined : 'polite'}
      className={cn(
        'flex items-start gap-3 rounded-sm border px-4 py-3 text-sm leading-relaxed',
        styles,
        className
      )}
    >
      <InfoIcon className="mt-0.5 h-4 w-4 shrink-0 text-elara-gold" aria-hidden="true" />
      <div>
        {title && <p className="font-ui text-xs font-semibold uppercase tracking-[0.12em] mb-0.5">{title}</p>}
        <div className="text-sm opacity-90">{children}</div>
      </div>
    </div>
  );
}

export default StatusBanner;

