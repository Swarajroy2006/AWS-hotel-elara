import ErrorState from '../ErrorState.jsx';

export function AdminContentErrorState({ message, onRetry }) {
  if (!message) return null;
  return <ErrorState message={message} onRetry={onRetry} />;
}

export default AdminContentErrorState;
