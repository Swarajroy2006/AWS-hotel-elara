const STATUS_OPTIONS = [
  { value: '', label: 'All statuses' },
  { value: 'DRAFT', label: 'Draft' },
  { value: 'PUBLISHED', label: 'Published' },
  { value: 'ARCHIVED', label: 'Archived' },
];

export function ContentStatusFilter({ value, onChange }) {
  return (
    <div className="flex items-center gap-2">
      <label htmlFor="content-status-filter" className="font-ui text-xs uppercase tracking-[0.12em] text-elara-muted">
        Status
      </label>
      <select
        id="content-status-filter"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="rounded-sm border elara-hairline bg-white px-3 py-2 text-sm text-elara-dark focus:border-elara-forest focus:outline-none"
      >
        {STATUS_OPTIONS.map((option) => (
          <option key={option.value || 'all'} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </div>
  );
}

export default ContentStatusFilter;
