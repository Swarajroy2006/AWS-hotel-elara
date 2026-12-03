import { Link } from 'react-router-dom';
import { cn } from '../../utils/cn.js';

const VARIANT_CLASSES = {
  primary:
    'bg-elara-forest text-elara-ivory border border-elara-forest hover:bg-elara-dark hover:border-elara-dark',
  dark: 'bg-elara-dark text-elara-ivory border border-elara-dark hover:bg-elara-forest',
  gold: 'bg-elara-gold text-elara-dark border border-elara-gold hover:bg-elara-gold-light',
  outline:
    'bg-transparent text-elara-forest border border-elara-forest/35 hover:border-elara-forest hover:bg-elara-forest/5',
  'outline-light':
    'bg-transparent text-elara-ivory border border-elara-ivory/45 hover:border-elara-ivory hover:bg-elara-ivory/10',
  secondary:
    'bg-elara-cream text-elara-dark border border-elara-cream hover:bg-elara-gold/20',
  ghost: 'bg-transparent text-elara-forest hover:bg-elara-forest/5 border border-transparent',
};

const SIZE_CLASSES = {
  sm: 'min-h-11 px-4 py-2 text-xs tracking-[0.14em]',
  md: 'min-h-11 px-6 py-3 text-xs tracking-[0.16em]',
  lg: 'min-h-12 px-6 py-3.5 text-xs tracking-[0.18em] sm:px-8',
};

/**
 * Reusable editorial button supporting <button>, <Link>, and <a> semantics.
 */
export function Button({
  children,
  to,
  href,
  variant = 'primary',
  size = 'md',
  className = '',
  type = 'button',
  ...props
}) {
  const classes = cn(
    'inline-flex items-center justify-center gap-2 rounded-sm font-ui font-medium uppercase transition-colors duration-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-elara-gold disabled:opacity-50 disabled:cursor-not-allowed',
    VARIANT_CLASSES[variant] || VARIANT_CLASSES.primary,
    SIZE_CLASSES[size] || SIZE_CLASSES.md,
    className
  );

  if (to) {
    return (
      <Link to={to} className={classes} {...props}>
        {children}
      </Link>
    );
  }

  if (href) {
    return (
      <a href={href} className={classes} {...props}>
        {children}
      </a>
    );
  }

  return (
    <button type={type} className={classes} {...props}>
      {children}
    </button>
  );
}

export default Button;

