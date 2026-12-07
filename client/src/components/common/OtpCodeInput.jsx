import { useEffect, useRef } from 'react';
import { cn } from '../../utils/cn.js';

/**
 * Keyboard-friendly segmented OTP code input (defaults to 6 numeric boxes).
 * Supports digit auto-advance, single-key overwrite, Backspace/Delete,
 * ArrowLeft/ArrowRight/Home/End navigation, clipboard paste, and SMS autofill.
 */
export function OtpCodeInput({
  id,
  name = 'one-time-code',
  label = 'Verification code',
  value = '',
  onChange,
  length = 6,
  disabled = false,
  required = false,
  autoFocus = false,
  invalid = false,
  describedBy,
  className = '',
  boxClassName = '',
}) {
  const inputRefs = useRef([]);
  const cleanDigits = String(value || '').replace(/\D/g, '').slice(0, length);
  const digits = Array.from({ length }, (_, index) => cleanDigits[index] || '');

  useEffect(() => {
    if (!autoFocus || disabled) return undefined;
    const timer = window.requestAnimationFrame(() => {
      const targetIndex = Math.min(cleanDigits.length, length - 1);
      inputRefs.current[targetIndex]?.focus();
    });
    return () => window.cancelAnimationFrame(timer);
    // Run only when autoFocus mounts or is toggled on
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoFocus]);

  const focusBox = (index) => {
    const clamped = Math.max(0, Math.min(length - 1, index));
    const el = inputRefs.current[clamped];
    if (!el) return;
    el.focus();
    el.select?.();
  };

  const emitDigits = (nextArray) => {
    onChange?.(nextArray.join('').slice(0, length));
  };

  const handleBoxChange = (index, rawValue) => {
    const incoming = String(rawValue || '').replace(/\D/g, '');
    if (!incoming) {
      const next = [...digits];
      next[index] = '';
      emitDigits(next);
      return;
    }

    // Handle multi-digit paste or OS autofill delivered through onChange
    if (incoming.length > 1) {
      const next = [...digits];
      const startIndex = incoming.length >= length ? 0 : index;
      const chars = incoming.slice(0, length - startIndex).split('');
      chars.forEach((char, offset) => {
        next[startIndex + offset] = char;
      });
      emitDigits(next);
      focusBox(Math.min(length - 1, startIndex + chars.length - 1));
      return;
    }

    const next = [...digits];
    next[index] = incoming;
    emitDigits(next);
    if (index < length - 1) {
      focusBox(index + 1);
    }
  };

  const handleKeyDown = (index, event) => {
    if (event.key === 'Backspace') {
      event.preventDefault();
      const next = [...digits];
      if (next[index]) {
        next[index] = '';
        emitDigits(next);
      } else if (index > 0) {
        next[index - 1] = '';
        emitDigits(next);
        focusBox(index - 1);
      }
      return;
    }

    if (event.key === 'Delete') {
      event.preventDefault();
      if (digits[index]) {
        const next = [...digits];
        next[index] = '';
        emitDigits(next);
      }
      return;
    }

    if (event.key === 'ArrowLeft') {
      event.preventDefault();
      if (index > 0) focusBox(index - 1);
      return;
    }

    if (event.key === 'ArrowRight') {
      event.preventDefault();
      if (index < length - 1) focusBox(index + 1);
      return;
    }

    if (event.key === 'Home') {
      event.preventDefault();
      focusBox(0);
      return;
    }

    if (event.key === 'End') {
      event.preventDefault();
      focusBox(length - 1);
      return;
    }

    // Allow overwrite when a box already holds a digit and user presses a numeric key
    if (/^[0-9]$/.test(event.key) && digits[index]) {
      event.preventDefault();
      const next = [...digits];
      next[index] = event.key;
      emitDigits(next);
      if (index < length - 1) {
        focusBox(index + 1);
      }
    }
  };

  const handlePaste = (index, event) => {
    const pasted = event.clipboardData?.getData('text') || '';
    const pastedDigits = pasted.replace(/\D/g, '');
    if (!pastedDigits) return;
    event.preventDefault();
    const startIndex = pastedDigits.length >= length ? 0 : index;
    const next = [...digits];
    const chars = pastedDigits.slice(0, length - startIndex).split('');
    chars.forEach((char, offset) => {
      next[startIndex + offset] = char;
    });
    emitDigits(next);
    focusBox(Math.min(length - 1, startIndex + chars.length - 1));
  };

  return (
    <div
      role="group"
      aria-label={`${length}-digit code`}
      className={cn('grid grid-cols-6 gap-2 sm:gap-2.5', className)}
    >
      {digits.map((digit, index) => {
        const isFirst = index === 0;
        const filled = Boolean(digit);
        return (
          <input
            key={index}
            ref={(el) => {
              inputRefs.current[index] = el;
            }}
            id={isFirst ? id : `${id}-${index + 1}`}
            name={isFirst ? name : undefined}
            type="text"
            inputMode="numeric"
            pattern="[0-9]*"
            autoComplete={isFirst ? 'one-time-code' : 'off'}
            spellCheck={false}
            maxLength={length}
            value={digit}
            disabled={disabled}
            required={required && isFirst}
            aria-label={isFirst ? undefined : `Digit ${index + 1} of ${length}`}
            aria-invalid={invalid ? 'true' : undefined}
            aria-describedby={isFirst ? describedBy : undefined}
            placeholder="·"
            onFocus={(event) => event.target.select()}
            onChange={(event) => handleBoxChange(index, event.target.value)}
            onKeyDown={(event) => handleKeyDown(index, event)}
            onPaste={(event) => handlePaste(index, event)}
            className={cn(
              'h-12 w-full rounded-lg border bg-white text-center font-ui text-lg font-semibold tabular-nums text-elara-dark transition-colors placeholder:text-elara-muted/45 focus:border-elara-forest focus:outline-none focus:ring-2 focus:ring-elara-forest/15 disabled:cursor-not-allowed disabled:bg-elara-ivory/60 disabled:text-elara-muted',
              invalid
                ? 'border-red-400 focus:border-red-600 focus:ring-red-200'
                : filled
                  ? 'border-elara-forest/55 bg-elara-ivory/30'
                  : 'border-elara-forest/20',
              boxClassName
            )}
          />
        );
      })}
    </div>
  );
}

export default OtpCodeInput;
