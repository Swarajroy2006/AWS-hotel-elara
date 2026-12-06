import Button from '../common/Button.jsx';

function ErrorState({
  title,
  message = 'Something went wrong. Please try again.',
  onRetry,
  retryLabel = 'Try again',
  action,
}) {
  return (
    <div
      role="alert"
      className="rounded-sm border border-red-300 bg-red-50 p-5 text-sm text-red-900"
    >
      {title && <p className="font-display text-lg text-red-950">{title}</p>}
      <p className={title ? 'mt-1 font-medium' : 'font-medium'}>{message}</p>
      {(onRetry || action) && (
        <div className="mt-4 flex flex-wrap items-center gap-3">
          {onRetry && (
            <Button type="button" variant="outline" size="sm" onClick={onRetry}>
              {retryLabel}
            </Button>
          )}
          {action}
        </div>
      )}
    </div>
  );
}

export default ErrorState;
