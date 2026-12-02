import { Info } from 'lucide-react';
import { cn } from '../../utils/cn.js';

/**
 * Subtle architectural notice banner used to communicate Phase 1 UI boundaries
 * without overpromising live backend persistence.
 */
export function StatusBanner({ title, children, variant = 'ivory', className = '' }) {
  const styles =
    variant === 'dark'
      ? 'border-elara-gold/35 bg-elara-forest/40 text-elara-ivory'
      : 'border-elara-forest/20 bg-elara-cream/80 text-elara-charcoal';

  return (
    <div
      role="status"
      className={cn(
        'flex items-start gap-3 rounded-sm border px-4 py-3 text-sm leading-relaxed',
        styles,
        className
      )}
    >
      <Info className="mt-0.5 h-4 w-4 shrink-0 text-elara-gold" aria-hidden="true" />
      <div>
        {title && <p className="font-ui text-xs font-semibold uppercase tracking-[0.12em] mb-0.5">{title}</p>}
        <div className="text-sm opacity-90">{children}</div>
      </div>
    </div>
  );
}

export default StatusBanner;

