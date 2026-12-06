import { useEffect, useRef } from 'react';

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(', ');

let activeLockCount = 0;
let savedBodyOverflow = '';

function acquireBodyScrollLock() {
  if (activeLockCount === 0) {
    savedBodyOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
  }
  activeLockCount += 1;

  return () => {
    activeLockCount = Math.max(0, activeLockCount - 1);
    if (activeLockCount === 0) {
      document.body.style.overflow = savedBodyOverflow;
    }
  };
}

function getFocusableElements(container) {
  if (!container) return [];
  return Array.from(container.querySelectorAll(FOCUSABLE_SELECTOR)).filter(
    (element) => !element.hasAttribute('disabled') && element.getAttribute('aria-hidden') !== 'true'
  );
}

/**
 * Shared accessible dialog behavior:
 * - Moves focus into the dialog on open (without unsafe mobile autoFocus on inputs)
 * - Traps Tab/Shift+Tab inside the dialog
 * - Closes on Escape when allowed
 * - Restores focus to the trigger element on close
 * - Reference-counts body scroll lock so nested/sequential dialogs restore cleanly
 */
export function useDialog({
  open,
  onClose,
  canClose = true,
  initialFocusRef = null,
  restoreFocusRef = null,
  containerRef: externalContainerRef = null,
} = {}) {
  const internalContainerRef = useRef(null);
  const containerRef = externalContainerRef || internalContainerRef;
  const previousFocusRef = useRef(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open) return undefined;

    previousFocusRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const restoreTargetNode = restoreFocusRef?.current;

    const releaseScrollLock = acquireBodyScrollLock();

    const focusTimer = window.requestAnimationFrame(() => {
      const container = containerRef.current;
      if (!container) return;

      const preferred = initialFocusRef?.current;
      if (preferred && container.contains(preferred)) {
        preferred.focus();
        return;
      }

      const focusable = getFocusableElements(container);
      if (focusable.length > 0) {
        focusable[0].focus();
      } else {
        container.focus();
      }
    });

    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        if (canClose) {
          event.stopPropagation();
          onCloseRef.current?.();
        }
        return;
      }

      if (event.key !== 'Tab') return;

      const container = containerRef.current;
      if (!container) return;

      const focusable = getFocusableElements(container);
      if (focusable.length === 0) {
        event.preventDefault();
        container.focus();
        return;
      }

      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const active = document.activeElement;

      if (!container.contains(active)) {
        event.preventDefault();
        (event.shiftKey ? last : first).focus();
        return;
      }

      if (event.shiftKey && active === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && active === last) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', handleKeyDown);

    return () => {
      window.cancelAnimationFrame(focusTimer);
      document.removeEventListener('keydown', handleKeyDown);
      releaseScrollLock();

      const restoreTarget = restoreTargetNode || previousFocusRef.current;
      if (restoreTarget && typeof restoreTarget.focus === 'function' && restoreTarget.isConnected) {
        restoreTarget.focus();
      }
    };
  }, [open, canClose, containerRef, initialFocusRef, restoreFocusRef]);

  return containerRef;
}

export default useDialog;
