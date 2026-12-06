function DateRangeFilter({ from, to, onFromChange, onToChange, fromLabel = 'From', toLabel = 'To' }) {
  return (
    <div className="flex flex-wrap items-end gap-3">
      <label className="flex flex-col gap-1">
        <span className="font-ui text-[10px] uppercase tracking-[0.12em] text-elara-muted">{fromLabel}</span>
        <input
          type="date"
          value={from}
          onChange={(event) => onFromChange(event.target.value)}
          className="h-10 rounded-sm border border-elara-forest/20 bg-white px-3 text-sm text-elara-dark"
        />
      </label>
      <label className="flex flex-col gap-1">
        <span className="font-ui text-[10px] uppercase tracking-[0.12em] text-elara-muted">{toLabel}</span>
        <input
          type="date"
          value={to}
          onChange={(event) => onToChange(event.target.value)}
          className="h-10 rounded-sm border border-elara-forest/20 bg-white px-3 text-sm text-elara-dark"
        />
      </label>
    </div>
  );
}

export default DateRangeFilter;
