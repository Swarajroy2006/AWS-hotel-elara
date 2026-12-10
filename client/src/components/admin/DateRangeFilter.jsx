import DateInput from '../common/DateInput.jsx';

function DateRangeFilter({ from, to, onFromChange, onToChange, fromLabel = 'From', toLabel = 'To' }) {
  return (
    <div className="flex flex-wrap items-end gap-3">
      <label className="flex flex-col gap-1">
        <span className="font-ui text-[10px] uppercase tracking-[0.12em] text-elara-muted">{fromLabel}</span>
        <DateInput
          id="date-range-from"
          value={from}
          onChange={onFromChange}
          className="h-10 w-40 rounded-sm border border-elara-forest/20 bg-white px-3 text-sm text-elara-dark"
          buttonClassName="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-sm border border-elara-forest/20 bg-white text-elara-forest hover:bg-elara-cream"
        />
      </label>
      <label className="flex flex-col gap-1">
        <span className="font-ui text-[10px] uppercase tracking-[0.12em] text-elara-muted">{toLabel}</span>
        <DateInput
          id="date-range-to"
          value={to}
          onChange={onToChange}
          min={from || undefined}
          className="h-10 w-40 rounded-sm border border-elara-forest/20 bg-white px-3 text-sm text-elara-dark"
          buttonClassName="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-sm border border-elara-forest/20 bg-white text-elara-forest hover:bg-elara-cream"
        />
      </label>
    </div>
  );
}

export default DateRangeFilter;
