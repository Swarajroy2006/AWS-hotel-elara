export function PublishButton({ status, busy, onPublish, onUnpublish }) {
  if (status === 'PUBLISHED') {
    return (
      <button
        type="button"
        disabled={busy}
        onClick={onUnpublish}
        className="rounded-sm border border-amber-300 bg-amber-50 px-3 py-1.5 font-ui text-xs uppercase tracking-[0.1em] text-amber-900 hover:bg-amber-100 disabled:opacity-50"
      >
        {busy ? 'Working…' : 'Unpublish'}
      </button>
    );
  }
  return (
    <button
      type="button"
      disabled={busy || status === 'ARCHIVED'}
      onClick={onPublish}
      className="rounded-sm border border-elara-forest bg-elara-forest px-3 py-1.5 font-ui text-xs uppercase tracking-[0.1em] text-elara-ivory hover:bg-elara-dark disabled:opacity-50"
    >
      {busy ? 'Publishing…' : 'Publish'}
    </button>
  );
}

export default PublishButton;
