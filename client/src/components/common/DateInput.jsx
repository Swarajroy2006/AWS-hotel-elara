import { useEffect, useRef, useState } from 'react';
import { CalendarBlankIcon } from '@phosphor-icons/react';
import { formatDateDDMMYYYY, parseDateDDMMYYYY } from '../../utils/formatters.js';

/**
 * Displays dates as DD/MM/YYYY while preserving the API's ISO YYYY-MM-DD value.
 * The native date input is used only as a calendar popup; its localized text
 * field is not exposed to users.
 */
export default function DateInput({
  id,
  name,
  value = '',
  onChange,
  min,
  max,
  required = false,
  disabled = false,
  className = '',
  containerClassName = '',
  buttonClassName = '',
  ariaInvalid = false,
  ariaDescribedBy,
  placeholder = 'DD/MM/YYYY',
  'aria-label': ariaLabel,
}) {
  const textInputRef = useRef(null);
  const calendarInputRef = useRef(null);
  const lastEmittedValueRef = useRef(value || '');
  const [displayValue, setDisplayValue] = useState(() => formatDateDDMMYYYY(value, ''));
  const [formatError, setFormatError] = useState('');

  useEffect(() => {
    const nextValue = value || '';
    if (nextValue !== lastEmittedValueRef.current) {
      lastEmittedValueRef.current = nextValue;
      setDisplayValue(formatDateDDMMYYYY(nextValue, ''));
      setFormatError('');
      textInputRef.current?.setCustomValidity('');
    }
  }, [value]);

  function emitValue(nextValue) {
    lastEmittedValueRef.current = nextValue;
    onChange?.(nextValue);
  }

  function getValidationError(isoValue) {
    if (min && isoValue < min) return 'Date must be on or after the minimum allowed date.';
    if (max && isoValue > max) return 'Date must be on or before the maximum allowed date.';
    return '';
  }

  function handleTextChange(event) {
    const nextText = event.target.value;
    setDisplayValue(nextText);

    if (!nextText.trim()) {
      setFormatError('');
      textInputRef.current?.setCustomValidity('');
      emitValue('');
      return;
    }

    const isoValue = parseDateDDMMYYYY(nextText);
    const validationError = isoValue
      ? getValidationError(isoValue)
      : 'Enter a valid date in DD/MM/YYYY format.';

    setFormatError(validationError);
    textInputRef.current?.setCustomValidity(validationError);
    emitValue(validationError ? '' : isoValue);
  }

  function handleCalendarChange(event) {
    const isoValue = event.target.value;
    if (!isoValue) return;
    const validationError = getValidationError(isoValue);
    setFormatError(validationError);
    setDisplayValue(validationError ? '' : formatDateDDMMYYYY(isoValue, ''));
    textInputRef.current?.setCustomValidity(validationError);
    emitValue(validationError ? '' : isoValue);
  }

  function openCalendar() {
    const picker = calendarInputRef.current;
    if (!picker || disabled) return;
    try {
      if (typeof picker.showPicker === 'function') picker.showPicker();
      else picker.click();
    } catch {
      picker.focus();
      picker.click();
    }
  }

  const describedBy = [ariaDescribedBy, formatError ? `${id}-format-error` : null]
    .filter(Boolean)
    .join(' ') || undefined;

  return (
    <div className={`min-w-0 ${containerClassName}`}>
      <div className="relative flex min-w-0 items-center gap-1">
        <input
          ref={textInputRef}
          id={id}
          name={name}
          type="text"
          inputMode="numeric"
          autoComplete="off"
          maxLength={10}
          placeholder={placeholder}
          value={displayValue}
          onChange={handleTextChange}
          aria-label={ariaLabel}
          aria-invalid={Boolean(ariaInvalid || formatError)}
          aria-describedby={describedBy}
          required={required}
          disabled={disabled}
          pattern="\\d{2}/\\d{2}/\\d{4}"
          className={className || 'min-w-0 flex-1 rounded-lg border border-elara-forest/20 bg-white px-3 py-2.5 text-sm text-elara-dark focus:border-elara-gold focus:outline-none'}
        />
        <button
          type="button"
          onClick={openCalendar}
          disabled={disabled}
          aria-label={`Open calendar for ${ariaLabel || id}`}
          className={buttonClassName || 'inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-elara-forest/20 bg-white text-elara-forest transition hover:bg-elara-cream disabled:cursor-not-allowed disabled:opacity-50'}
        >
          <CalendarBlankIcon className="h-4 w-4" aria-hidden="true" />
        </button>
        <input
          ref={calendarInputRef}
          data-testid={`${id}-calendar`}
          type="date"
          value={value || ''}
          min={min}
          max={max}
          onChange={handleCalendarChange}
          disabled={disabled}
          tabIndex={-1}
          aria-hidden="true"
          className="pointer-events-none absolute right-0 top-0 h-px w-px overflow-hidden opacity-0"
        />
      </div>
      {formatError && (
        <p id={`${id}-format-error`} className="mt-1 text-xs text-red-700" role="alert">
          {formatError}
        </p>
      )}
    </div>
  );
}
