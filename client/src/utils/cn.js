/**
 * Merges conditional CSS class names without external overhead.
 * Filters out falsy values and joins with a single space.
 */
export function cn(...classes) {
  return classes.filter(Boolean).join(' ');
}

