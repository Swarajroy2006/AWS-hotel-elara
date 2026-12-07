function LoadingSkeleton({ rows = 5, label = 'Loading…' }) {
  return (
    <div
      role="status"
      aria-busy="true"
      aria-live="polite"
      className="space-y-3 rounded-xl border elara-hairline bg-white p-6 shadow-card"
    >
      <span className="sr-only">{label}</span>
      <div aria-hidden="true" className="flex items-center justify-between gap-4 pb-2">
        <div className="h-5 w-48 animate-pulse rounded-md bg-elara-cream/80 motion-reduce:animate-none" />
        <div className="h-4 w-24 animate-pulse rounded-md bg-elara-ivory motion-reduce:animate-none" />
      </div>
      {Array.from({ length: rows }).map((_, idx) => (
        <div
          key={idx}
          aria-hidden="true"
          className="h-11 w-full animate-pulse rounded-lg bg-elara-ivory/85 motion-reduce:animate-none"
        />
      ))}
    </div>
  );
}

export default LoadingSkeleton;
