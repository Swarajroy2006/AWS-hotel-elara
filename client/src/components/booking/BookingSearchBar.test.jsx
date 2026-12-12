import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import BookingSearchBar from './BookingSearchBar.jsx';
import { renderWithProviders } from '../../test/test-utils.jsx';
import * as bookingsService from '../../services/api/bookingsService.js';
import * as roomsService from '../../services/api/roomsService.js';

vi.mock('../../services/api/bookingsService.js', () => ({
  quoteBooking: vi.fn(),
  createBooking: vi.fn(),
  retryBookingPayment: vi.fn(),
  verifyBookingPayment: vi.fn(),
}));

vi.mock('../../services/api/roomsService.js', () => ({
  getRooms: vi.fn().mockResolvedValue({ rooms: [] }),
}));

const MOCK_ROOM = {
  roomId: 'elara-suite',
  name: 'The Elara Suite',
  category: 'Signature Suite',
  pricePerNight: 18500,
  maxOccupancy: 3,
};

describe('BookingSearchBar accessibility and availability flow', () => {
  it('associates labels, validates date range, and focuses the first invalid field', async () => {
    const user = userEvent.setup();
    renderWithProviders(<BookingSearchBar mode="hero" />, { booking: true });

    const checkIn = screen.getByLabelText(/check-in/i);
    const checkOut = screen.getByLabelText(/check-out/i);
    expect(checkIn).toHaveAttribute('name', 'checkIn');
    expect(checkOut).toHaveAttribute('name', 'checkOut');

    await user.clear(checkOut);
    await user.type(checkOut, '01/01/2020');
    await user.click(screen.getByRole('button', { name: /search rooms/i }));

    expect(screen.getByText(/date must be on or after the minimum allowed date/i)).toBeInTheDocument();
    expect(checkOut).toHaveAttribute('aria-invalid', 'true');
    expect(checkOut).toHaveFocus();
  });

  it('announces loading and availability results, preserves values on failure, and supports retry', async () => {
    const user = userEvent.setup();
    vi.mocked(roomsService.getRooms).mockResolvedValueOnce({ rooms: [MOCK_ROOM] });
    vi.mocked(bookingsService.quoteBooking)
      .mockRejectedValueOnce(new Error('Network unavailable'))
      .mockResolvedValueOnce({
        available: true,
        pricing: {
          roomSubtotal: 37000,
          discountAmount: 0,
          taxRate: 0.12,
          taxAmount: 4440,
          serviceFeeAmount: 1000,
          totalAmount: 42440,
        },
        cancellationPolicy: { summary: 'Free cancellation up to 48 hours before check-in.' },
      });

    renderWithProviders(<BookingSearchBar mode="detail" room={MOCK_ROOM} />, { booking: true });

    const promoInput = screen.getByLabelText(/promo code/i);
    await user.type(promoInput, 'ELARA10');
    await user.click(screen.getByRole('button', { name: /check availability/i }));

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(/network unavailable/i);
    expect(promoInput).toHaveValue('ELARA10');

    await user.click(screen.getByRole('button', { name: /try again/i }));

    await waitFor(() => {
      expect(screen.getByText(/all selected rooms are available/i)).toBeInTheDocument();
    });
  });

  it('sends ISO date-only values in availability API payloads', async () => {
    const user = userEvent.setup();
    vi.mocked(bookingsService.quoteBooking).mockResolvedValueOnce({
      available: true,
      cancellationPolicy: { summary: 'Free cancellation up to 48 hours before check-in.' },
    });
    vi.mocked(roomsService.getRooms).mockResolvedValueOnce({ rooms: [] });

    renderWithProviders(<BookingSearchBar mode="detail" room={MOCK_ROOM} />, { booking: true });

    const checkIn = screen.getByLabelText('Check-in');
    const checkOut = screen.getByLabelText('Check-out');
    await user.clear(checkIn);
    await user.type(checkIn, '10/12/2099');
    await user.clear(checkOut);
    await user.type(checkOut, '13/12/2099');
    await user.click(screen.getByRole('button', { name: /check availability/i }));

    await waitFor(() => {
      expect(bookingsService.quoteBooking).toHaveBeenCalledWith(
        expect.objectContaining({
          checkIn: '2099-12-10',
          checkOut: '2099-12-13',
        })
      );
    });
  });
});
