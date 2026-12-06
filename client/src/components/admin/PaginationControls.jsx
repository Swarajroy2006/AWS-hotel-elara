import Button from '../common/Button.jsx';

function PaginationControls({
  hasPrevPage = false,
  hasNextPage = false,
  onPrev,
  onNext,
  limit,
  onLimitChange,
  itemCount = 0,
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-elara-forest/15 pt-4">
      <div className="flex items-center gap-3 text-xs text-elara-muted">
        <span>Showing {itemCount} {itemCount === 1 ? 'record' : 'records'}</span>
        {onLimitChange && (
          <label className="flex items-center gap-2">
            <span>Per page</span>
            <select
              aria-label="Records per page"
              value={limit}
              onChange={(event) => onLimitChange(Number(event.target.value))}
              className="rounded-sm border border-elara-forest/20 bg-white px-2 py-1 text-xs text-elara-dark"
            >
              {[10, 25, 50, 100].map((size) => (
                <option key={size} value={size}>
                  {size}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>

      <div className="flex items-center gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={!hasPrevPage}
          onClick={onPrev}
        >
          Previous
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={!hasNextPage}
          onClick={onNext}
        >
          Next
        </Button>
      </div>
    </div>
  );
}

export default PaginationControls;
