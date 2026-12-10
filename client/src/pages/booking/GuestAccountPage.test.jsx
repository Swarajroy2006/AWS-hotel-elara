import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import GuestAccountPage from './GuestAccountPage.jsx';
import * as authService from '../../services/api/authService.js';

const futureCheckIn = new Date(Date.now() + 10 * 86400000).toISOString().slice(0, 10);
const futureCheckOut = new Date(Date.now() + 12 * 86400000).toISOString().slice(0, 10);

const sampleBookings = [
  {
    bookingId: 'bk-failed-hold-1',
    roomId: 'forest-terrace-king',
    roomName: 'Forest Terrace King',
    rooms: [
      {
        roomId: 'forest-terrace-king',
        roomName: 'Forest Terrace King',
        guestCount: 2,
        adults: 2,
        children: 0,
        pricePerNight: 42771,
        roomSubtotal: 85542,
      },
    ],
    checkIn: futureCheckIn,
    checkOut: futureCheckOut,
    nights: [futureCheckIn, futureCheckOut],
    guestCount: 2,
    adults: 2,
    children: 0,
    totalPrice: 105217,
    currency: 'INR',
    pricing: {
      currency: 'INR',
      roomSubtotal: 85542,
      discountAmount: 0,
      taxAmount: 15398,
      serviceFeeAmount: 4277,
      totalAmount: 105217,
    },
    cancellationPolicy: {
      summary: 'Free cancellation up to 48h before check-in.',
      freeCancellationUntil: new Date(Date.now() + 8 * 86400000).toISOString(),
    },
    status: 'PENDING_PAYMENT',
    paymentStatus: 'FAILED',
    razorpayTransactionId: 'pay_FailedAttempt99',
    holdExpiresAtEpoch: Math.floor(Date.now() / 1000) + 900,
    holdExpiresAt: new Date(Date.now() + 900000).toISOString(),
    timeline: [
      {
        eventId: 'ev-1',
        type: 'BOOKING_CREATED',
        label: 'Reservation hold created',
        description: 'Held 1 room for 2 nights.',
        timestamp: '2026-12-01T10:00:00.000Z',
      },
      {
        eventId: 'ev-2',
        type: 'PAYMENT_FAILED',
        label: 'Demo payment failed',
        description: 'Simulated failure.',
        timestamp: '2026-12-02T10:00:00.000Z',
      },
    ],
  },
];

const mockUser = {
  userId: 'guest-1',
  firstName: 'Elara',
  lastName: 'Guest',
  email: 'guest@example.com',
  phoneNumber: '+918697459659',
  emailVerified: false,
  phoneVerified: true,
  accountStatus: 'ACTIVE',
};
const mockRefreshUser = vi.fn();

vi.mock('../../context/AuthContext.jsx', () => ({
  useAuth: () => ({
    user: mockUser,
    refreshUser: mockRefreshUser,
  }),
}));

vi.mock('../../services/api/authService.js', () => ({
  resendRegistrationOtp: vi.fn(async () => ({ message: 'Code sent', resendAfterSeconds: 0 })),
  verifyRegistrationContact: vi.fn(async () => ({ message: 'Verified' })),
  changeCurrentPassword: vi.fn(async () => ({ message: 'Password updated. Sign in again on your devices.' })),
  requestEmailChange: vi.fn(),
  requestPhoneChange: vi.fn(),
  updateCurrentProfile: vi.fn(),
  verifyEmailChange: vi.fn(),
  verifyPhoneChange: vi.fn(),
  uploadProfilePhoto: vi.fn(),
  removeProfilePhoto: vi.fn(),
}));

vi.mock('../../services/api/bookingsService.js', () => ({
  getMyBookings: vi.fn(async () => sampleBookings),
  retryBookingPayment: vi.fn(async () => ({
    booking: { ...sampleBookings[0], paymentStatus: 'CREATED' },
    checkout: {
      bookingId: 'bk-failed-hold-1',
      amount: 10521700,
      currency: 'INR',
      roomName: 'Forest Terrace King',
      holdExpiresAt: sampleBookings[0].holdExpiresAt,
    },
  })),
  simulateBookingPayment: vi.fn(async () => ({
    ...sampleBookings[0],
    status: 'CONFIRMED',
    paymentStatus: 'SIMULATED',
    invoiceId: 'INV-ELARA-202612-BKFAILED',
  })),
  getBookingInvoice: vi.fn(async () => ({
    invoiceId: 'INV-ELARA-202612-BKFAILED',
    bookingId: 'bk-failed-hold-1',
    issuedAt: '2026-12-07T10:00:00.000Z',
    status: 'PENDING_PAYMENT',
    simulatedPaymentDisclaimer: 'Simulated demo payment record. No real funds were collected.',
    hotel: { name: 'Hotel Elara' },
    guest: { name: 'Elara Guest', email: 'guest@example.com' },
    stay: { checkIn: futureCheckIn, checkOut: futureCheckOut, nights: 2, guestCount: 2, adults: 2, children: 0 },
    pricing: {
      currency: 'INR',
      totalAmount: 105217,
      lineItems: [{ code: 'ROOM_1', label: 'Forest Terrace King (2 nights)', amount: 85542 }],
    },
  })),
  cancelBooking: vi.fn(),
  resendBookingConfirmation: vi.fn(),
  sendBookingReminder: vi.fn(),
  modifyBooking: vi.fn(),
  quoteBooking: vi.fn(),
}));

vi.mock('../../services/api/roomsService.js', () => ({
  getRooms: vi.fn(async () => ({ rooms: [] })),
}));

describe('GuestAccountPage booking management', () => {
  it('displays payment retry UI, status timeline, and invoice modal', async () => {
    const { container } = render(
      <MemoryRouter initialEntries={['/account?view=bookings']}>
        <GuestAccountPage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Forest Terrace King')).toBeInTheDocument();
    });
    expect(screen.getByText(/\d{2}\/\d{2}\/\d{4} – \d{2}\/\d{2}\/\d{4} · 2/)).toBeInTheDocument();
    expect(screen.getByText('pay_FailedAttempt99')).toBeInTheDocument();

    // Payment retry UI is shown for FAILED hold
    expect(screen.getByRole('button', { name: 'Retry payment' })).toBeInTheDocument();
    expect(screen.getByText(/Last payment attempt failed/i)).toBeInTheDocument();
    expect(screen.queryByText(/Test Mode/i)).not.toBeInTheDocument();

    // Status timeline toggle
    fireEvent.click(screen.getByRole('button', { name: /View status timeline \(2\)/i }));
    expect(screen.getByText('Reservation hold created')).toBeInTheDocument();
    expect(screen.getByText('Demo payment failed')).toBeInTheDocument();
    expect([...container.querySelectorAll('time')].some((time) => time.textContent.startsWith('01/12/2026'))).toBe(true);

    // Invoice modal
    fireEvent.click(screen.getByRole('button', { name: 'View invoice' }));
    await waitFor(() => {
      expect(screen.getByRole('dialog', { name: 'INV-ELARA-202612-BKFAILED' })).toBeInTheDocument();
    });
    expect(screen.queryByText(/No real funds were collected/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Demo Receipt/i)).not.toBeInTheDocument();
    expect(screen.getByText('07/12/2026')).toBeInTheDocument();
  });

  it('shows verified account when mobile is verified, lets user verify unverified email, and supports password change', async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter initialEntries={['/account']}>
        <GuestAccountPage />
      </MemoryRouter>
    );

    expect(screen.getByText('Verified account')).toBeInTheDocument();
    expect(screen.getByText('Email address not verified yet.')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Verify email' }));
    expect(authService.resendRegistrationOtp).toHaveBeenCalledWith({
      channel: 'email',
      contact: 'guest@example.com',
    });

    const otpFirstBox = await screen.findByLabelText(/Enter the 6-digit code sent to/i);
    await user.type(otpFirstBox, '569919');
    await user.click(screen.getByRole('button', { name: 'Confirm email verification' }));
    await waitFor(() => {
      expect(authService.verifyRegistrationContact).toHaveBeenCalledWith({
        channel: 'email',
        contact: 'guest@example.com',
        code: '569919',
      });
    });
    expect(mockRefreshUser).toHaveBeenCalled();

    const changePasswordHeading = screen.getByRole('heading', { name: 'Change password' });
    const changePasswordForm = changePasswordHeading.closest('form');
    const scoped = within(changePasswordForm);

    expect(scoped.queryByRole('button', { name: /show current password/i })).not.toBeInTheDocument();
    expect(screen.getAllByLabelText('Current password')).toHaveLength(1);

    await user.type(scoped.getByLabelText('Current password'), 'OldPass123!');
    await user.type(scoped.getByLabelText('New password'), 'NewPass123!@#');
    await user.type(scoped.getByLabelText('Confirm new password'), 'NewPass123!@#');
    await user.click(scoped.getByRole('button', { name: 'Update password' }));

    await waitFor(() => {
      expect(authService.changeCurrentPassword).toHaveBeenCalledWith({
        currentPassword: 'OldPass123!',
        newPassword: 'NewPass123!@#',
      });
    });
  });
});
