import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import BookingInvoiceModal from './BookingInvoiceModal.jsx';

const sampleInvoice = {
  invoiceId: 'INV-ELARA-202612-773DA3AF',
  bookingId: '773da3af-ed98-4a21-a3de-5c4ee6197e8e',
  issuedAt: '2026-12-07T10:00:00.000Z',
  status: 'CONFIRMED',
  paymentStatus: 'CAPTURED',
  payment: {
    status: 'CAPTURED',
    transactionId: 'pay_TestTxn123456',
    razorpayPaymentId: 'pay_TestTxn123456',
    razorpayOrderId: 'order_TestOrder123',
  },
  hotel: {
    name: 'Hotel Elara',
    address: 'EM-4/1, Sector-V, Salt Lake, Kolkata-700091, West Bengal, India',
    phone: '+91 8697459659',
    email: 'info@hotelelara.xyz',
    website: 'https://hotelelara.xyz',
  },
  guest: {
    name: 'Admin User',
    email: 'admin@hotelelara.xyz',
  },
  stay: {
    checkIn: '2026-12-21',
    checkOut: '2026-12-24',
    nights: 3,
    guestCount: 2,
    adults: 2,
    children: 0,
  },
  rooms: [
    {
      roomId: 'deluxe-botanical-king',
      roomName: 'Deluxe Botanical King',
      guestCount: 2,
      pricePerNight: 15500,
      roomSubtotal: 46500,
    },
  ],
  pricing: {
    currency: 'INR',
    totalAmount: 57195,
    lineItems: [
      {
        code: 'ROOM_deluxe-botanical-king',
        label: 'Deluxe Botanical King (3 nights)',
        amount: 46500,
      },
      { code: 'TAX_GST', label: 'GST (18%)', amount: 8370 },
      { code: 'SERVICE_FEE', label: 'Service & hospitality fee (5%)', amount: 2325 },
    ],
  },
  cancellationPolicy: {
    summary: 'Free cancellation until 2026-12-19 00:00 UTC (48h before check-in).',
  },
};

describe('BookingInvoiceModal', () => {
  it('renders hotel logo, address, phone, email, and itemized stay charges', () => {
    render(<BookingInvoiceModal invoice={sampleInvoice} onClose={vi.fn()} />);

    expect(screen.getByRole('dialog', { name: 'INV-ELARA-202612-773DA3AF' })).toBeInTheDocument();
    expect(screen.getByAltText('Hotel Elara, Salt Lake, Kolkata')).toBeInTheDocument();
    expect(
      screen.getByText('EM-4/1, Sector-V, Salt Lake, Kolkata-700091, West Bengal, India')
    ).toBeInTheDocument();
    expect(screen.getByText('+91 8697459659')).toBeInTheDocument();
    expect(screen.getByText('info@hotelelara.xyz')).toBeInTheDocument();
    expect(screen.getByText('Deluxe Botanical King (3 nights)')).toBeInTheDocument();
    expect(screen.getByText(/₹15,500 \/ night/)).toBeInTheDocument();
    expect(screen.getByText('₹57,195')).toBeInTheDocument();
    expect(screen.getByText('pay_TestTxn123456')).toBeInTheDocument();
    expect(screen.getByText(/Free cancellation until 2026-12-19/)).toBeInTheDocument();
  });

  it('shows when an invoice has no recorded payment transaction ID', () => {
    const expiredInvoice = {
      ...sampleInvoice,
      status: 'EXPIRED',
      paymentStatus: 'EXPIRED',
      payment: { status: 'EXPIRED' },
    };

    render(<BookingInvoiceModal invoice={expiredInvoice} onClose={vi.fn()} />);

    expect(screen.getByText('Razorpay transaction ID')).toBeInTheDocument();
    expect(screen.getByText('No transaction recorded')).toBeInTheDocument();
  });

  it('sets a clean document title for PDF export, prints, and restores title afterprint', () => {
    const originalTitle = 'Guest Account | Hotel Elara';
    document.title = originalTitle;
    const printSpy = vi.spyOn(window, 'print').mockImplementation(() => {});

    render(<BookingInvoiceModal invoice={sampleInvoice} onClose={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Print / Save PDF' }));

    expect(printSpy).toHaveBeenCalledTimes(1);
    expect(document.title).toBe('INV-ELARA-202612-773DA3AF - Hotel Elara Invoice');

    fireEvent(window, new Event('afterprint'));
    expect(document.title).toBe(originalTitle);

    printSpy.mockRestore();
  });
});
