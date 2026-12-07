import { CheckCircleIcon, EyeSlashIcon } from '@phosphor-icons/react';

export function PublishButton({ status, busy, onPublish, onUnpublish }) {
  if (status === 'PUBLISHED') {
    return (
      <button
        type="button"
        disabled={busy}
        onClick={onUnpublish}
        className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-3 py-1.5 font-ui text-xs font-medium text-amber-900 transition-colors hover:bg-amber-100 disabled:opacity-50"
      >
        <EyeSlashIcon className="h-3.5 w-3.5" aria-hidden="true" />
        <span>{busy ? 'Working…' : 'Unpublish'}</span>
      </button>
    );
  }
  return (
    <button
      type="button"
      disabled={busy || status === 'ARCHIVED'}
      onClick={onPublish}
      className="inline-flex items-center gap-1.5 rounded-lg border border-elara-forest bg-elara-forest px-3 py-1.5 font-ui text-xs font-medium text-elara-ivory transition-colors hover:bg-elara-dark disabled:opacity-50"
    >
      <CheckCircleIcon className="h-3.5 w-3.5" aria-hidden="true" />
      <span>{busy ? 'Publishing…' : 'Publish'}</span>
    </button>
  );
}

export default PublishButton;
