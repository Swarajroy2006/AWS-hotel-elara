import { useId } from 'react';
import Button from '../common/Button.jsx';
import ModalDialog from '../common/ModalDialog.jsx';

function ConfirmActionDialog({
  open,
  title,
  description,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  variant = 'primary',
  busy = false,
  backdropClassName = '',
  onConfirm,
  onCancel,
  children,
}) {
  const titleId = useId();
  const descriptionId = useId();

  return (
    <ModalDialog
      open={open}
      onClose={onCancel}
      canClose={!busy}
      closeOnBackdrop={!busy}
      labelledBy={titleId}
      describedBy={description ? descriptionId : undefined}
      backdropClassName={backdropClassName}
      className="max-w-md rounded-2xl border elara-hairline bg-white p-6 shadow-xl"
    >
      <h3 id={titleId} className="font-display text-2xl text-elara-dark">
        {title}
      </h3>
      {description && (
        <p id={descriptionId} className="mt-2 text-sm leading-relaxed text-elara-muted">
          {description}
        </p>
      )}
      {children && <div className="mt-4 space-y-3">{children}</div>}
      <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        <Button
          type="button"
          variant="outline"
          disabled={busy}
          onClick={onCancel}
        >
          {cancelLabel}
        </Button>
        <Button
          type="button"
          variant={variant}
          disabled={busy}
          onClick={onConfirm}
        >
          {busy ? 'Processing…' : confirmLabel}
        </Button>
      </div>
    </ModalDialog>
  );
}

export default ConfirmActionDialog;
