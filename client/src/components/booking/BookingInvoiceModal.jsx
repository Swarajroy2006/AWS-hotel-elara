import { useEffect, useRef } from 'react';
import {
  EnvelopeIcon,
  GlobeSimpleIcon,
  MapPinIcon,
  PhoneIcon,
  PrinterIcon,
  XIcon,
} from '@phosphor-icons/react';
import { HOTEL_INFO } from '../../constants/hotelInfo.js';
import Button from '../common/Button.jsx';
import ModalDialog from '../common/ModalDialog.jsx';
import { formatCurrency, formatDateDDMMYYYY, formatDateTextDDMMYYYY } from '../../utils/formatters.js';

const BOOKING_STATUS_META = {
  CONFIRMED: {
    label: 'Confirmed',
    badgeClass: 'border-elara-forest/25 bg-elara-forest/10 text-elara-forest',
  },
  COMPLETED: {
    label: 'Completed',
    badgeClass: 'border-elara-forest/25 bg-elara-forest/10 text-elara-forest',
  },
  CHECKED_IN: {
    label: 'Checked in',
    badgeClass: 'border-elara-forest/25 bg-elara-forest/10 text-elara-forest',
  },
  CHECKED_OUT: {
    label: 'Checked out',
    badgeClass: 'border-elara-forest/25 bg-elara-forest/10 text-elara-forest',
  },
  PENDING_PAYMENT: {
    label: 'Pending payment',
    badgeClass: 'border-amber-300 bg-amber-50 text-amber-900',
  },
  CANCELLED: {
    label: 'Cancelled',
    badgeClass: 'border-red-200 bg-red-50 text-red-800',
  },
  EXPIRED: {
    label: 'Expired',
    badgeClass: 'border-stone-300 bg-stone-100 text-stone-700',
  },
};

const PAYMENT_STATUS_LABEL = {
  CAPTURED: 'Paid',
  SIMULATED: 'Paid',
  CREATED: 'Pending',
  FAILED: 'Failed',
  EXPIRED: 'Expired',
  PARTIALLY_PAID: 'Partially Paid',
};

function formatDate(value) {
  return formatDateDDMMYYYY(value);
}

function getRoomDetailForLineItem(item, rooms = []) {
  if (!item?.code?.startsWith('ROOM_') || !Array.isArray(rooms) || rooms.length === 0) {
    return null;
  }
  const roomId = item.code.slice('ROOM_'.length);
  const match = rooms.find((room) => room.roomId === roomId);
  if (!match || !match.pricePerNight) return null;
  return {
    pricePerNight: match.pricePerNight,
    guestCount: match.guestCount,
  };
}

export function BookingInvoiceModal({ invoice, onClose }) {
  const currency = invoice?.pricing?.currency || 'INR';
  const previousTitleRef = useRef(null);

  useEffect(() => {
    const restoreTitle = () => {
      if (previousTitleRef.current !== null) {
        document.title = previousTitleRef.current;
        previousTitleRef.current = null;
      }
    };

    window.addEventListener('afterprint', restoreTitle);
    return () => {
      window.removeEventListener('afterprint', restoreTitle);
      restoreTitle();
    };
  }, []);

  const hotelName = invoice?.hotel?.name || HOTEL_INFO.name;
  const hotelAddress = invoice?.hotel?.address || HOTEL_INFO.address.full;
  const hotelPhone = invoice?.hotel?.phone || HOTEL_INFO.contact.phone;
  const hotelEmail = invoice?.hotel?.email || HOTEL_INFO.contact.conciergeEmail;
  const hotelWebsite = invoice?.hotel?.website || 'https://hotelelara.xyz';
  const hotelWebsiteLabel = hotelWebsite.replace(/^https?:\/\//, '').replace(/\/$/, '');

  const statusMeta = BOOKING_STATUS_META[invoice?.status] || {
    label: invoice?.status || 'Pending',
    badgeClass: 'border-elara-forest/20 bg-elara-ivory text-elara-forest',
  };
  const paymentLabel =
    PAYMENT_STATUS_LABEL[invoice?.paymentStatus] ||
    (invoice?.status === 'CONFIRMED' ? 'Paid' : 'Pending');
  const razorpayTransactionId =
    invoice?.payment?.transactionId ||
    invoice?.razorpayTransactionId ||
    invoice?.razorpayPaymentId ||
    invoice?.payment?.razorpayPaymentId ||
    null;
  const paymentSummary = invoice?.paymentSummary || {};
  const amountDue = Number(paymentSummary.amountDue || 0);

  const handlePrint = () => {
    if (invoice?.invoiceId) {
      if (previousTitleRef.current === null) {
        previousTitleRef.current = document.title;
      }
      document.title = `${invoice.invoiceId} - ${hotelName} Invoice`;
    }
    window.print();
  };

  return (
    <ModalDialog
      open={Boolean(invoice)}
      onClose={onClose}
      labelledBy="invoice-modal-title"
      backdropClassName="elara-invoice-backdrop"
      className="elara-invoice-dialog max-w-3xl rounded-xl border elara-hairline p-0 shadow-2xl"
    >
      {invoice && (
        <div className="bg-white text-elara-charcoal">
          {/* Screen-only modal utility header */}
          <div className="flex items-center justify-between border-b elara-hairline bg-elara-ivory/75 px-6 py-3 print:hidden sm:px-8">
            <p className="font-ui text-xs font-medium text-elara-muted">
              Tax invoice &amp; stay folio
            </p>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-elara-forest/15 bg-white text-elara-muted transition-colors hover:bg-elara-ivory hover:text-elara-dark"
            >
              <XIcon className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          {/* Printable A4 Invoice Template */}
          <article className="elara-invoice-sheet p-6 sm:p-10">
            {/* Property letterhead + Invoice identification */}
            <header className="flex flex-col justify-between gap-6 border-b-2 border-elara-gold/45 pb-6 print:flex-row print:items-start sm:flex-row sm:items-start">
              <div className="space-y-3">
                <img
                  src={HOTEL_INFO.logo.wordmark}
                  alt={`${hotelName}, ${HOTEL_INFO.address.city}`}
                  width={184}
                  height={55}
                  className="h-auto w-44 object-contain brightness-[0.38] contrast-125 print:w-44"
                />
                <div className="space-y-1 text-xs leading-relaxed text-elara-muted">
                  <p className="flex items-start gap-2">
                    <MapPinIcon className="mt-0.5 h-3.5 w-3.5 shrink-0 text-elara-gold" aria-hidden="true" />
                    <span>{hotelAddress}</span>
                  </p>
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                    <span className="inline-flex items-center gap-1.5">
                      <PhoneIcon className="h-3.5 w-3.5 shrink-0 text-elara-gold" aria-hidden="true" />
                      <span>{hotelPhone}</span>
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <EnvelopeIcon className="h-3.5 w-3.5 shrink-0 text-elara-gold" aria-hidden="true" />
                      <span>{hotelEmail}</span>
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <GlobeSimpleIcon className="h-3.5 w-3.5 shrink-0 text-elara-gold" aria-hidden="true" />
                      <span>{hotelWebsiteLabel}</span>
                    </span>
                  </div>
                </div>
              </div>

              <div className="print:text-right sm:text-right">
                <p className="font-ui text-[11px] font-semibold uppercase tracking-[0.18em] text-elara-gold">
                  Tax Invoice
                </p>
                <h2
                  id="invoice-modal-title"
                  className="mt-1 whitespace-nowrap font-display text-xl tracking-tight text-elara-dark sm:text-[23px]"
                >
                  {invoice.invoiceId}
                </h2>
                <div className="mt-2.5 flex flex-wrap items-center gap-2 print:justify-end sm:justify-end">
                  <span
                    className={`inline-flex items-center rounded-full border px-3 py-0.5 font-ui text-xs font-medium ${statusMeta.badgeClass}`}
                  >
                    {statusMeta.label}
                  </span>
                </div>
              </div>
            </header>

            {/* Billing, Stay & Invoice Reference Grid */}
            <section
              aria-label="Guest and reservation summary"
              className="mt-6 grid gap-5 rounded-lg border elara-hairline bg-elara-ivory/55 p-4 text-xs print:grid-cols-3 print:rounded-md sm:grid-cols-3 sm:p-5"
            >
              <div>
                <p className="font-ui text-[11px] font-semibold uppercase tracking-[0.12em] text-elara-muted">
                  Billed to
                </p>
                <p className="mt-1.5 text-sm font-semibold text-elara-dark">
                  {invoice.guest?.name || 'Elara Guest'}
                </p>
                {invoice.guest?.email && (
                  <p className="mt-0.5 break-all text-elara-muted">{invoice.guest.email}</p>
                )}
                {invoice.guest?.phone && (
                  <p className="mt-0.5 text-elara-muted">{invoice.guest.phone}</p>
                )}
              </div>

              <div>
                <p className="font-ui text-[11px] font-semibold uppercase tracking-[0.12em] text-elara-muted">
                  Stay details
                </p>
                <dl className="mt-1.5 space-y-1 text-elara-charcoal">
                  <div className="flex justify-between gap-2 sm:block">
                    <dt className="inline text-elara-muted">Check-in: </dt>
                    <dd className="inline font-medium text-elara-dark">
                      {formatDate(invoice.stay?.checkIn)}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-2 sm:block">
                    <dt className="inline text-elara-muted">Check-out: </dt>
                    <dd className="inline font-medium text-elara-dark">
                      {formatDate(invoice.stay?.checkOut)}
                    </dd>
                  </div>
                  <p className="text-elara-muted">
                    {invoice.stay?.nights}{' '}
                    {invoice.stay?.nights === 1 ? 'night' : 'nights'} ·{' '}
                    {invoice.stay?.guestCount}{' '}
                    {invoice.stay?.guestCount === 1 ? 'guest' : 'guests'}
                    {invoice.stay?.adults !== undefined && (
                      <span>
                        {' '}
                        ({invoice.stay.adults}{' '}
                        {invoice.stay.adults === 1 ? 'adult' : 'adults'}
                        {invoice.stay.children > 0
                          ? `, ${invoice.stay.children} ${invoice.stay.children === 1 ? 'child' : 'children'}`
                          : ''}
                        )
                      </span>
                    )}
                  </p>
                </dl>
              </div>

              <div>
                <p className="font-ui text-[11px] font-semibold uppercase tracking-[0.12em] text-elara-muted">
                  Invoice details
                </p>
                <dl className="mt-1.5 space-y-1">
                  <div>
                    <dt className="inline text-elara-muted">Issued: </dt>
                    <dd className="inline font-medium text-elara-dark">
                      {formatDate(invoice.issuedAt)}
                    </dd>
                  </div>
                  <div>
                    <dt className="inline text-elara-muted">Payment: </dt>
                    <dd className="inline font-medium text-elara-dark">{paymentLabel}</dd>
                  </div>
                  <div>
                    <dt className="block text-elara-muted">Booking reference</dt>
                    <dd className="mt-0.5 break-all font-mono text-[11px] text-elara-dark">
                      {invoice.bookingId}
                    </dd>
                  </div>
                  {razorpayTransactionId && (
                    <div>
                      <dt className="block text-elara-muted">Razorpay transaction ID</dt>
                      <dd className="mt-0.5 break-all font-mono text-[11px] font-medium text-elara-dark">
                        {razorpayTransactionId}
                      </dd>
                    </div>
                  )}
                </dl>
              </div>
            </section>

            {/* Itemized Charges Table */}
            <section aria-labelledby="invoice-charges-heading" className="mt-6">
              <h3
                id="invoice-charges-heading"
                className="mb-2.5 font-ui text-xs font-semibold uppercase tracking-[0.12em] text-elara-muted"
              >
                Itemized charges
              </h3>
              <div className="overflow-hidden rounded-lg border elara-hairline print:rounded-md">
                <table className="w-full border-collapse text-sm">
                  <caption className="sr-only">Itemized booking charges</caption>
                  <thead>
                    <tr className="bg-elara-forest text-elara-ivory">
                      <th
                        scope="col"
                        className="px-4 py-2.5 text-left font-ui text-xs font-medium uppercase tracking-[0.08em]"
                      >
                        Description
                      </th>
                      <th
                        scope="col"
                        className="px-4 py-2.5 text-right font-ui text-xs font-medium uppercase tracking-[0.08em]"
                      >
                        Amount ({currency})
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {(invoice.pricing?.lineItems || []).map((item) => {
                      const roomDetail = getRoomDetailForLineItem(item, invoice.rooms);
                      return (
                        <tr key={item.code} className="border-b elara-hairline/70 last:border-b-0">
                          <td className="px-4 py-3 text-elara-dark">
                            <p className="font-medium">{item.label}</p>
                            {roomDetail && (
                              <p className="mt-0.5 text-xs text-elara-muted">
                                {formatCurrency(roomDetail.pricePerNight, currency)} / night
                                {roomDetail.guestCount
                                  ? ` · ${roomDetail.guestCount} ${roomDetail.guestCount === 1 ? 'guest' : 'guests'}`
                                  : ''}
                              </p>
                            )}
                          </td>
                          <td
                            className={`px-4 py-3 text-right font-medium tabular-nums ${
                              item.amount < 0 ? 'text-green-800' : 'text-elara-dark'
                            }`}
                          >
                            {item.amount < 0
                              ? `-${formatCurrency(Math.abs(item.amount), currency)}`
                              : formatCurrency(item.amount, currency)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                  <tfoot>
                    <tr className="border-t-2 border-elara-forest bg-elara-ivory/80">
                      <td className="px-4 py-3.5 font-display text-lg font-medium text-elara-dark">
                        Total ({currency})
                      </td>
                      <td className="px-4 py-3.5 text-right font-display text-xl font-semibold tabular-nums text-elara-dark">
                        {formatCurrency(invoice.pricing?.totalAmount, currency)}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </section>

            <section aria-label="Payment summary" className="mt-6 rounded-lg border border-elara-gold/35 bg-elara-ivory/55 p-4 text-sm">
              {invoice.modificationNotice && (
                <p className="font-semibold text-elara-forest">{invoice.modificationNotice}</p>
              )}
              <dl className="mt-2 grid gap-1 sm:grid-cols-3">
                <div><dt className="text-elara-muted">Updated total</dt><dd className="font-semibold">{formatCurrency(paymentSummary.totalAmount ?? invoice.pricing?.totalAmount, currency)}</dd></div>
                <div><dt className="text-elara-muted">Amount paid</dt><dd className="font-semibold">{formatCurrency(paymentSummary.amountPaid || 0, currency)}</dd></div>
                <div><dt className="text-elara-muted">Amount due</dt><dd className="font-semibold">{formatCurrency(amountDue, currency)}</dd></div>
              </dl>
              {amountDue > 0 && <p className="mt-2 font-medium text-amber-900">Due amount: {formatCurrency(amountDue, currency)}</p>}
            </section>

            {/* Cancellation & Property Hours */}
            <section
              aria-label="Stay and cancellation policy"
              className="mt-6 rounded-lg border elara-hairline bg-elara-ivory/45 p-4 text-xs leading-relaxed text-elara-muted print:rounded-md"
            >
              {invoice.cancellationPolicy?.summary && (
                <p>
                  <strong className="font-semibold text-elara-dark">Cancellation policy: </strong>
                  {formatDateTextDDMMYYYY(invoice.cancellationPolicy.summary)}
                </p>
              )}
              <p className={invoice.cancellationPolicy?.summary ? 'mt-1.5' : ''}>
                <strong className="font-semibold text-elara-dark">Check-in &amp; front desk: </strong>
                Check-in from {HOTEL_INFO.hours.checkIn} · Check-out by {HOTEL_INFO.hours.checkOut} ·
                Front desk {HOTEL_INFO.hours.frontDesk}.
              </p>
            </section>

            {/* Stationery Footer */}
            <footer className="mt-7 flex flex-col justify-between gap-2 border-t elara-hairline pt-4 text-[11px] text-elara-muted print:flex-row print:items-center sm:flex-row sm:items-center">
              <p>Thank you for choosing {hotelName}. We look forward to welcoming you.</p>
              <p className="font-medium text-elara-charcoal/80">
                {hotelPhone} · {hotelEmail}
              </p>
            </footer>
          </article>

          {/* Screen-only bottom actions */}
          <div className="flex flex-wrap justify-end gap-3 border-t elara-hairline bg-elara-ivory/50 px-6 py-4 print:hidden sm:px-8">
            <Button type="button" variant="primary" size="sm" onClick={handlePrint}>
              <PrinterIcon className="h-4 w-4" aria-hidden="true" />
              Print / Save PDF
            </Button>
            <Button type="button" variant="outline" size="sm" onClick={onClose}>
              Close invoice
            </Button>
          </div>
        </div>
      )}
    </ModalDialog>
  );
}

export default BookingInvoiceModal;
