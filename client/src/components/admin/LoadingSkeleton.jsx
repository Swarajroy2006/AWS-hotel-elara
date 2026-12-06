function LoadingSkeleton({ rows = 5, label = 'Loading…' }) {
  return (
    <div
      role="status"
      aria-busy="true"
      aria-live="polite"
      className="space-y-3 rounded-sm border elara-hairline bg-white p-6"
    >
      <span className="sr-only">{label}</span>
      <div aria-hidden="true" className="h-5 w-48 animate-pulse motion-reduce:animate-none rounded-sm bg-elara-ivory" />
      {Array.from({ length: rows }).map((_, idx) => (
        <div
          key={idx}
          aria-hidden="true"
          className="h-10 w-full animate-pulse motion-reduce:animate-none rounded-sm bg-elara-ivory/80"
        />
      ))}
    </div>
  );
}

export default LoadingSkeleton;
