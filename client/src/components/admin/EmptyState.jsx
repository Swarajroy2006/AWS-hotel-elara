function EmptyState({ title = 'No records found', message = 'Try adjusting your filters or date range.', action }) {
  return (
    <div className="border elara-hairline bg-white p-8 text-center">
      <p className="font-display text-xl text-elara-dark">{title}</p>
      <p className="mt-2 text-sm text-elara-muted">{message}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export default EmptyState;
