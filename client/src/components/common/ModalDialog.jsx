import { cn } from '../../utils/cn.js';
import { useDialog } from '../../hooks/useDialog.js';

/**
 * Reusable accessible modal dialog shell with focus trapping, Escape handling,
 * focus restoration, body scroll locking, and overscroll containment.
 */
export function ModalDialog({
  open,
  onClose,
  labelledBy,
  describedBy,
  canClose = true,
  closeOnBackdrop = true,
  initialFocusRef = null,
  restoreFocusRef = null,
  className = '',
  backdropClassName = '',
  children,
}) {
  const dialogRef = useDialog({
    open,
    onClose,
    canClose,
    initialFocusRef,
    restoreFocusRef,
  });

  if (!open) return null;

  return (
    <div
      className={cn(
        'fixed inset-0 z-50 flex items-center justify-center overflow-y-auto overscroll-contain bg-elara-dark/60 p-4 transition-opacity duration-200 motion-reduce:transition-none',
        backdropClassName
      )}
      role="presentation"
      onClick={(event) => {
        if (closeOnBackdrop && canClose && event.target === event.currentTarget) {
          onClose?.();
        }
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={labelledBy}
        aria-describedby={describedBy || undefined}
        tabIndex={-1}
        className={cn(
          'my-auto max-h-[90vh] w-full overflow-y-auto overscroll-contain rounded-sm bg-white shadow-2xl focus:outline-none',
          className
        )}
      >
        {children}
      </div>
    </div>
  );
}

export default ModalDialog;
