import Button from '../common/Button.jsx';

function ErrorState({ message = 'Something went wrong.', onRetry }) {
  return (
    <div role="alert" className="border border-red-300 bg-red-50 p-5 text-sm text-red-900">
      <p className="font-medium">{message}</p>
      {onRetry && (
        <div className="mt-3">
          <Button type="button" variant="outline" size="sm" onClick={onRetry}>
            Try again
          </Button>
        </div>
      )}
    </div>
  );
}

export default ErrorState;
