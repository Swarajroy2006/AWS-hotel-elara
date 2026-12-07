import ModalDialog from '../../common/ModalDialog.jsx';

export function OptimisticConflictDialog({ open, message, onReload, onClose }) {
  return (
    <ModalDialog
      open={open}
      labelledBy="conflict-dialog-title"
      onClose={onClose}
      backdropClassName="z-[60]"
      className="max-w-md rounded-2xl border elara-hairline p-6"
    >
      <div className="space-y-4">
        <h2 id="conflict-dialog-title" className="font-display text-2xl text-elara-dark">
          Content updated elsewhere
        </h2>
        <p className="text-sm leading-relaxed text-elara-charcoal">
          {message || 'This content item was modified by another editor since you loaded it. Reload the latest version before saving your changes.'}
        </p>
        <div className="flex justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-sm border elara-hairline px-4 py-2 font-ui text-xs uppercase tracking-[0.12em] text-elara-charcoal hover:bg-elara-cream"
          >
            Dismiss
          </button>
          <button
            type="button"
            onClick={onReload}
            className="rounded-sm bg-elara-forest px-4 py-2 font-ui text-xs uppercase tracking-[0.12em] text-elara-ivory hover:bg-elara-dark"
          >
            Reload latest
          </button>
        </div>
      </div>
    </ModalDialog>
  );
}

export default OptimisticConflictDialog;
