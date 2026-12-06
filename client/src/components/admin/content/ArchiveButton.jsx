import { useState } from 'react';
import ConfirmActionDialog from '../ConfirmActionDialog.jsx';

export function ArchiveButton({ status, itemLabel, busy, onArchive, onRestore }) {
  const [confirmOpen, setConfirmOpen] = useState(false);

  if (status === 'ARCHIVED') {
    return (
      <button
        type="button"
        disabled={busy}
        onClick={onRestore}
        className="rounded-sm border border-elara-forest/30 bg-white px-3 py-1.5 font-ui text-xs uppercase tracking-[0.1em] text-elara-forest hover:bg-elara-cream disabled:opacity-50"
      >
        {busy ? 'Restoring…' : 'Restore'}
      </button>
    );
  }

  return (
    <>
      <button
        type="button"
        disabled={busy}
        onClick={() => setConfirmOpen(true)}
        className="rounded-sm border border-red-200 bg-white px-3 py-1.5 font-ui text-xs uppercase tracking-[0.1em] text-red-800 hover:bg-red-50 disabled:opacity-50"
      >
        Archive
      </button>
      <ConfirmActionDialog
        open={confirmOpen}
        title="Archive editorial item?"
        description={`"${itemLabel}" will be removed from public pages and moved to Archived. You can restore it to Draft later.`}
        confirmLabel="Archive"
        confirmVariant="danger"
        loading={busy}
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
