const STATUS_STYLES = {
  PUBLISHED: 'border-emerald-300 bg-emerald-50 text-emerald-900',
  DRAFT: 'border-amber-300 bg-amber-50 text-amber-900',
  ARCHIVED: 'border-stone-300 bg-stone-100 text-stone-700',
};

export function ContentStatusBadge({ status }) {
  const normalized = status || 'DRAFT';
  const style = STATUS_STYLES[normalized] || STATUS_STYLES.DRAFT;
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 font-ui text-[10px] font-medium uppercase tracking-[0.12em] ${style}`}
    >
      {normalized}
    </span>
  );
}

export default ContentStatusBadge;
