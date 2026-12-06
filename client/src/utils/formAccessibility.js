/**
 * Focuses the first invalid form control matching field order in a validation error map.
 */
export function focusFirstInvalidField(errors, fieldOrder, container = document) {
  if (!errors || typeof errors !== 'object') return false;
  const firstKey = fieldOrder.find((key) => Boolean(errors[key]));
  if (!firstKey) return false;

  const target =
    container.getElementById?.(firstKey) ||
    container.querySelector?.(`[id="${firstKey}"], [name="${firstKey}"]`);
  if (target && typeof target.focus === 'function') {
    target.focus();
    return true;
  }
  return false;
}

/**
 * Joins optional help and error element IDs for aria-describedby.
 */
export function getDescribedBy(...ids) {
  const valid = ids.filter(Boolean);
  return valid.length > 0 ? valid.join(' ') : undefined;
}
