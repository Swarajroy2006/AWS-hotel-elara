import { SpinnerGapIcon } from '@phosphor-icons/react';
import { cn } from '../../utils/cn.js';

/**
 * Branded loading screen for route guards, session checks, and initial view loads.
 */
export function LoadingScreen({
  title = 'Loading…',
  subtitle = '',
  fullScreen = false,
  compact = false,
  className = '',
}) {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-busy="true"
      className={cn(
        'flex flex-col items-center justify-center text-center',
        fullScreen ? 'min-h-[60vh] px-4 py-16' : compact ? 'px-4 py-10' : 'px-4 py-16',
        className
      )}
    >
      <div className="w-full max-w-sm rounded-2xl border elara-hairline bg-white px-6 py-8 shadow-card">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full border border-elara-gold/40 bg-elara-ivory text-elara-forest">
          <SpinnerGapIcon
            className="h-6 w-6 animate-spin motion-reduce:animate-none"
            aria-hidden="true"
          />
        </div>
        <p className="mt-4 font-display text-xl text-elara-dark">{title}</p>
        {subtitle && (
          <p className="mt-1.5 text-sm leading-relaxed text-elara-muted">{subtitle}</p>
        )}
      </div>
    </div>
  );
}

export default LoadingScreen;
