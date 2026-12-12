import StatusBadge from './StatusBadge.jsx';
import { formatDateTimeDDMMYYYY } from '../../utils/formatters.js';

function BookingTimeline({ events = [], booking }) {
  const items = [...events];
  if (items.length === 0 && booking) {
    items.push({
      auditId: 'created',
      action: 'BOOKING_CREATED',
      actorEmail: booking.guest?.email || 'Guest',
      createdAt: booking.createdAt,
      afterSummary: { status: 'PENDING_PAYMENT' },
    });
    if (booking.payment?.simulatedAt || booking.payment?.capturedAt) {
      items.push({
        auditId: 'paid',
        action: 'PAYMENT_COMPLETED',
        actorEmail: booking.guest?.email || 'Guest',
        createdAt: booking.payment.simulatedAt || booking.payment.capturedAt,
        afterSummary: { paymentStatus: booking.payment.status },
      });
    }
  }

  return (
    <div className="border elara-hairline bg-white p-6">
      <h3 className="font-display text-2xl text-elara-dark">Operational timeline</h3>
      {items.length === 0 ? (
        <p className="mt-3 text-sm text-elara-muted">No operational events recorded yet.</p>
      ) : (
        <ol className="mt-4 space-y-4 border-l border-elara-forest/20 pl-4">
          {items.map((event) => (
            <li key={event.auditId} className="relative">
              <span className="absolute -left-[21px] top-1.5 h-2.5 w-2.5 rounded-full bg-elara-gold" />
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-ui text-xs font-medium uppercase tracking-[0.1em] text-elara-dark">
                  {String(event.action || '').replaceAll('_', ' ')}
                </p>
                <span className="text-xs text-elara-muted">
                  {formatDateTimeDDMMYYYY(event.createdAt)}
                </span>
              </div>
              <p className="mt-1 text-xs text-elara-muted">
                Actor: {event.actorEmail || event.actorUserId || 'SYSTEM'}
                {event.reason ? ` • Reason: ${event.reason}` : ''}
              </p>
              {event.afterSummary?.status && (
                <div className="mt-1.5">
                  <StatusBadge status={event.afterSummary.status} />
                </div>
              )}
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

export default BookingTimeline;
