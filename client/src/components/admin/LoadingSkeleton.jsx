function LoadingSkeleton({ rows = 5 }) {
  return (
    <div aria-busy="true" aria-label="Loading content" className="space-y-3 border elara-hairline bg-white p-6">
      <div className="h-5 w-48 animate-pulse rounded-sm bg-elara-ivory" />
      {Array.from({ length: rows }).map((_, idx) => (
        <div key={idx} className="h-10 w-full animate-pulse rounded-sm bg-elara-ivory/80" />
      ))}
    </div>
  );
}

export default LoadingSkeleton;
