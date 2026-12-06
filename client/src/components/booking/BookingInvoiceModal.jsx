import Button from '../common/Button.jsx';
import { formatCurrency } from '../../utils/formatters.js';

function formatDate(value) {
  if (!value) return '—';
  const date = new Date(value.length === 10 ? `${value}T00:00:00.000Z` : value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat('en-US', {
    dateStyle: 'medium',
    timeZone: 'UTC',
  }).format(date);
}

export function BookingInvoiceModal({ invoice, onClose }) {
  if (!invoice) return null;
  const currency = invoice.pricing?.currency || 'INR';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-elara-dark/60 p-4"
      role="presentation"
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="invoice-modal-title"
        className="my-8 w-full max-w-2xl rounded-sm bg-white p-6 shadow-2xl sm:p-8"
      >
        <div className="flex flex-wrap items-start justify-between gap-4 border-b elara-hairline pb-5">
          <div>
            <p className="font-ui text-[11px] uppercase tracking-[0.18em] text-elara-gold">
              {invoice.hotel?.name || 'Hotel Elara'} · Tax Invoice / Demo Receipt
            </p>
            <h2 id="invoice-modal-title" className="mt-1 font-display text-2xl text-elara-dark">
              {invoice.invoiceId}
            </h2>
            <p className="mt-1 text-xs text-elara-muted">
              Booking Ref: {invoice.bookingId} · Issued {formatDate(invoice.issuedAt)}
            </p>
          </div>
          <span className="rounded-sm border border-elara-forest/20 bg-elara-ivory px-3 py-1 text-xs font-medium text-elara-forest">
            {invoice.status}
          </span>
        </div>

        <div className="mt-5 grid gap-4 border-b elara-hairline pb-5 text-sm sm:grid-cols-2">
          <div>
            <p className="font-ui text-[11px] uppercase tracking-[0.12em] text-elara-muted">Billed to</p>
            <p className="mt-1 font-medium text-elara-dark">{invoice.guest?.name}</p>
            {invoice.guest?.email && <p className="text-elara-muted">{invoice.guest.email}</p>}
          </div>
          <div>
            <p className="font-ui text-[11px] uppercase tracking-[0.12em] text-elara-muted">Stay details</p>
            <p className="mt-1 text-elara-dark">
              {formatDate(invoice.stay?.checkIn)} – {formatDate(invoice.stay?.checkOut)} ({invoice.stay?.nights}{' '}
              {invoice.stay?.nights === 1 ? 'night' : 'nights'})
            </p>
            <p className="text-elara-muted">
              {invoice.stay?.guestCount} guests ({invoice.stay?.adults} adults
              {invoice.stay?.children > 0 ? `, ${invoice.stay.children} children` : ''})
            </p>
          </div>
        </div>

        <div className="mt-5">
          <h3 className="font-ui text-xs font-medium uppercase tracking-[0.12em] text-elara-muted">
            Itemized charges
          </h3>
          <table className="mt-3 w-full text-sm">
            <tbody>
              {(invoice.pricing?.lineItems || []).map((item) => (
                <tr key={item.code} className="border-b elara-hairline/60">
                  <td className="py-2.5 text-elara-dark">{item.label}</td>
                  <td
                    className={`py-2.5 text-right font-medium ${
                      item.amount < 0 ? 'text-green-800' : 'text-elara-dark'
                    }`}
                  >
                    {item.amount < 0
                      ? `-${formatCurrency(Math.abs(item.amount), currency)}`
                      : formatCurrency(item.amount, currency)}
                  </td>
                </tr>
              ))}
              <tr>
                <td className="pt-4 font-display text-lg text-elara-dark">Total</td>
                <td className="pt-4 text-right font-display text-lg text-elara-dark">
                  {formatCurrency(invoice.pricing?.totalAmount, currency)}
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        {invoice.cancellationPolicy?.summary && (
          <p className="mt-5 rounded-sm bg-elara-ivory p-3 text-xs leading-relaxed text-elara-muted">
            <strong className="text-elara-dark">Cancellation policy: </strong>
            {invoice.cancellationPolicy.summary}
          </p>
        )}

        <p className="mt-4 rounded-sm border border-amber-200 bg-amber-50 p-3 text-xs text-amber-950">
          {invoice.simulatedPaymentDisclaimer}
        </p>

        <div className="mt-6 flex flex-wrap justify-end gap-3 print:hidden">
          <Button type="button" variant="outline" size="sm" onClick={() => window.print()}>
            Print / Save PDF
          </Button>
          <Button type="button" variant="primary" size="sm" onClick={onClose}>
            Close invoice
          </Button>
        </div>
      </section>
    </div>
  );
}

export default BookingInvoiceModal;
