import { cn } from '../../utils/cn.js';

/**
 * Consistent editorial heading block with optional eyebrow and concise description.
 */
export function SectionHeader({
  eyebrow,
  title,
  description,
  align = 'left',
  theme = 'light',
  className = '',
}) {
  const isCentered = align === 'center';
  const isDark = theme === 'dark';

  return (
    <header
      className={cn(
        'max-w-2xl',
        isCentered && 'mx-auto text-center',
        className
      )}
    >
      {eyebrow && (
        <p
          className={cn(
            'font-ui text-xs font-medium tracking-[0.2em] uppercase mb-3',
            isDark ? 'text-elara-gold-light' : 'text-elara-gold'
          )}
        >
          {eyebrow}
        </p>
      )}
      <h2
        className={cn(
          'font-display text-3xl sm:text-4xl lg:text-[2.65rem] font-normal leading-[1.15]',
          isDark ? 'text-elara-ivory' : 'text-elara-dark'
        )}
      >
        {title}
      </h2>
      {description && (
        <p
          className={cn(
            'mt-4 text-base leading-relaxed',
            isDark ? 'text-elara-ivory/80' : 'text-elara-muted'
          )}
        >
          {description}
        </p>
      )}
    </header>
  );
}

export default SectionHeader;

