import { useState } from 'react';
import { ArchiveIcon, ArrowCounterClockwiseIcon } from '@phosphor-icons/react';
import ConfirmActionDialog from '../ConfirmActionDialog.jsx';

export function ArchiveButton({ status, itemLabel, busy, onArchive, onRestore }) {
  const [confirmOpen, setConfirmOpen] = useState(false);

  if (status === 'ARCHIVED') {
    return (
      <button
        type="button"
        disabled={busy}
        onClick={onRestore}
        className="inline-flex items-center gap-1.5 rounded-lg border border-elara-forest/30 bg-white px-3 py-1.5 font-ui text-xs font-medium text-elara-forest transition-colors hover:bg-elara-ivory disabled:opacity-50"
      >
        <ArrowCounterClockwiseIcon className="h-3.5 w-3.5" aria-hidden="true" />
        <span>{busy ? 'Restoring…' : 'Restore'}</span>
      </button>
    );
  }

  return (
    <>
      <button
        type="button"
        disabled={busy}
        onClick={() => setConfirmOpen(true)}
        className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-white px-3 py-1.5 font-ui text-xs font-medium text-red-800 transition-colors hover:bg-red-50 disabled:opacity-50"
      >
        <ArchiveIcon className="h-3.5 w-3.5" aria-hidden="true" />
        <span>Archive</span>
      </button>
      <ConfirmActionDialog
        open={confirmOpen}
        title="Archive editorial item?"
        description={`"${itemLabel}" will be removed from public pages and moved to Archived. You can restore it to Draft later.`}
        confirmLabel="Archive"
        confirmVariant="danger"
        loading={busy}
        backdropClassName="z-[60]"
        onClose={() => setConfirmOpen(false)}
        onConfirm={async () => {
          await onArchive();
          setConfirmOpen(false);
        }}
      />
    </>
  );
}

export default ArchiveButton;
