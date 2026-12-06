function EmptyState({ title = 'No records found', message = 'Try adjusting your filters or date range.', action }) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="rounded-sm border elara-hairline bg-white p-6 text-center sm:p-8"
    >
      <p className="font-display text-xl text-elara-dark">{title}</p>
      <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-elara-muted">{message}</p>
      {action && <div className="mt-5 flex justify-center">{action}</div>}
    </div>
  );
}

export default EmptyState;
