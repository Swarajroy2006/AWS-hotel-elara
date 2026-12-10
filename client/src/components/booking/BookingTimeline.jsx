import { formatDateTimeDDMMYYYY } from '../../utils/formatters.js';

function formatTimestamp(value) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return formatDateTimeDDMMYYYY(value, value);
}

export function BookingTimeline({ timeline = [] }) {
  if (!Array.isArray(timeline) || timeline.length === 0) {
    return (
      <p className="text-xs text-elara-muted">No lifecycle events recorded yet.</p>
    );
  }

  return (
    <ol className="space-y-3 border-l border-elara-forest/20 pl-4" aria-label="Booking status timeline">
      {timeline.map((event) => (
        <li key={event.eventId || `${event.type}-${event.timestamp}`} className="relative text-xs">
          <span
            aria-hidden="true"
            className="absolute -left-[21px] top-1 h-2.5 w-2.5 rounded-full border border-elara-forest bg-elara-ivory"
          />
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <span className="font-medium text-elara-dark">{event.label || event.type}</span>
            <time className="text-[11px] text-elara-muted" dateTime={event.timestamp}>
              {formatTimestamp(event.timestamp)}
            </time>
          </div>
          {event.description && (
            <p className="mt-0.5 text-elara-muted">{event.description}</p>
          )}
        </li>
      ))}
    </ol>
  );
}

export default BookingTimeline;
