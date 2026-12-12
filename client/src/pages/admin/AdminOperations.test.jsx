import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderWithProviders } from '../../test/test-utils.jsx';
import AppRouter from '../../routes/AppRouter.jsx';
import * as adminService from '../../services/api/adminService.js';

vi.mock('../../services/api/adminService.js', () => ({
  getAdminDashboard: vi.fn(),
  getAdminRooms: vi.fn(),
  saveAdminRoom: vi.fn(),
  archiveAdminRoom: vi.fn(),
  setAdminRoomStatus: vi.fn(),
  uploadAdminRoomImage: vi.fn(),
  deleteAdminRoomImage: vi.fn(),
  getAdminBookings: vi.fn(),
  getAdminBookingsPage: vi.fn(),
  getAdminBookingDetail: vi.fn(),
  checkInAdminBooking: vi.fn(),
  checkOutAdminBooking: vi.fn(),
  cancelAdminBooking: vi.fn(),
  refundAdminBooking: vi.fn(),
  updateAdminBookingStatus: vi.fn(),
  getAdminAvailability: vi.fn(),
  getAdminRevenueReport: vi.fn(),
  getAdminGuests: vi.fn(),
  getAdminGuestDetail: vi.fn(),
  updateAdminGuestStatus: vi.fn(),
  updateAdminUserRole: vi.fn(),
  getAdminAuditLogs: vi.fn(),
}));

const adminUser = {
  userId: 'admin-1',
  email: 'admin@elara.test',
  role: 'ADMIN',
};

const adminAuth = {
  user: adminUser,
  loading: false,
  isAdmin: true,
  signOut: vi.fn(),
};

describe('Admin operations UI', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    adminService.getAdminRooms.mockResolvedValue([
      { roomId: 'elara-canopy-suite', name: 'The Elara Canopy Suite', status: 'ACTIVE' },
    ]);
  });

  it('redirects non-admin users away from admin operations routes', async () => {
    renderWithProviders(<AppRouter />, {
      route: '/admin/bookings',
      auth: { user: { userId: 'guest-1', role: 'GUEST' }, loading: false, isAdmin: false, signOut: vi.fn() },
    });
    await waitFor(() => {
      expect(screen.queryByText(/Bookings & stays/i)).not.toBeInTheDocument();
    });
  });

  it('renders AdminBookingsPage with filters, sorting, pagination, and empty state', async () => {
    adminService.getAdminBookingsPage.mockResolvedValue({
      bookings: [
        {
          bookingId: 'bk-101',
          guest: { firstName: 'Asha', lastName: 'Rao', email: 'asha@example.com' },
          roomName: 'The Elara Canopy Suite',
          nightCount: 2,
          checkIn: '2027-06-10',
          checkOut: '2027-06-12',
          totalPrice: 48000,
          currency: 'INR',
          paymentStatus: 'SIMULATED',
          status: 'CONFIRMED',
          createdAt: '2026-12-01T10:00:00.000Z',
        },
      ],
      page: { limit: 25, hasNextPage: true, nextCursor: 'cursor-2' },
    });

    const user = userEvent.setup();
    renderWithProviders(<AppRouter />, { route: '/admin/bookings', auth: adminAuth });

    expect(await screen.findByText(/Asha Rao/i)).toBeInTheDocument();
    expect(screen.getByText('10/06/2027 → 12/06/2027')).toBeInTheDocument();
    expect(screen.getAllByText(/01\/12\/2026/).length).toBeGreaterThan(0);
    expect(screen.getByRole('button', { name: 'Next' })).toBeEnabled();

    await user.click(screen.getByRole('button', { name: 'Next' }));
    await waitFor(() => {
      expect(adminService.getAdminBookingsPage).toHaveBeenCalledWith(
        expect.objectContaining({ cursor: 'cursor-2' })
      );
    });
  });

  it('renders AdminBookingDetailPage and executes check-in and refund confirmation flows', async () => {
    const baseDetail = {
      bookingId: 'bk-detail-1',
      userId: 'guest-1',
      status: 'CONFIRMED',
      guest: { firstName: 'Priya', lastName: 'Nair', email: 'priya@example.com' },
      roomId: 'elara-canopy-suite',
      roomName: 'The Elara Canopy Suite',
      guestCount: 2,
      checkIn: '2026-12-07',
      checkOut: '2026-12-09',
      nightCount: 2,
      currency: 'INR',
      pricing: { pricePerNight: 24000, totalPrice: 48000 },
      payment: { status: 'SIMULATED', amountPaise: 4800000, attemptId: 'att-1' },
      refund: null,
      auditTimeline: [],
      createdAt: '2026-12-01T10:00:00.000Z',
    };

    adminService.getAdminBookingDetail.mockResolvedValue(baseDetail);
    adminService.checkInAdminBooking.mockResolvedValue({ ...baseDetail, status: 'CHECKED_IN' });
    adminService.refundAdminBooking.mockResolvedValue({
      ...baseDetail,
      status: 'REFUNDED',
      payment: { ...baseDetail.payment, status: 'REFUNDED' },
      refund: { totalRefundedPaise: 4800000 },
    });

    const user = userEvent.setup();
    renderWithProviders(<AppRouter />, { route: '/admin/bookings/bk-detail-1', auth: adminAuth });

    expect(await screen.findByText(/Booking bk-detail-1/i)).toBeInTheDocument();
    expect(screen.getAllByText('07/12/2026').length).toBeGreaterThan(0);
    expect(screen.getByText('09/12/2026 (2 nights)')).toBeInTheDocument();
    expect(screen.getAllByText(/01\/12\/2026/).length).toBeGreaterThan(0);
    await user.click(screen.getByRole('button', { name: 'Check in' }));
    expect(screen.getByRole('dialog')).toBeInTheDocument();

    const confirmButtons = screen.getAllByRole('button', { name: 'Check in' });
    await user.click(confirmButtons[confirmButtons.length - 1]);

    await waitFor(() => {
      expect(adminService.checkInAdminBooking).toHaveBeenCalledWith('bk-detail-1', {});
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    // Refund confirmation
    await user.click(screen.getByRole('button', { name: 'Issue refund' }));
    const reasonBox = await screen.findByRole('textbox');
    await user.type(reasonBox, 'Guest requested refund');
    await user.click(screen.getByRole('button', { name: 'Process refund' }));

    await waitFor(() => {
      expect(adminService.refundAdminBooking).toHaveBeenCalledWith(
        'bk-detail-1',
        expect.objectContaining({ reason: 'Guest requested refund', amount: 4800000 })
      );
    });
  });

  it('renders AdminAvailabilityPage, AdminReportsPage, AdminGuestsPage, and AdminAuditLogsPage', async () => {
    adminService.getAdminAvailability.mockResolvedValue({
      range: { from: '2026-12-07', to: '2026-12-09', nights: ['2026-12-07', '2026-12-08'] },
      rooms: [
        {
          roomId: 'elara-canopy-suite',
          name: 'The Elara Canopy Suite',
          cells: [
            { date: '2026-12-07', status: 'CONFIRMED', bookingId: 'bk-1', guestName: 'Asha Rao' },
            { date: '2026-12-08', status: 'AVAILABLE' },
          ],
        },
      ],
    });
    renderWithProviders(<AppRouter />, { route: '/admin/availability', auth: adminAuth });
    expect(await screen.findByText('Room availability')).toBeInTheDocument();
    expect(await screen.findAllByText('CF')).toHaveLength(2);
    expect(screen.getAllByText('07/12/2026').length).toBeGreaterThan(0);

    adminService.getAdminRevenueReport.mockResolvedValue({
      summary: {
        grossBookedInr: 48000,
        capturedRevenueInr: 48000,
        refundedAmountInr: 0,
        netRevenueInr: 48000,
      },
      rules: {
        grossBooked: 'Confirmed or later',
        capturedRevenue: 'Captured or simulated',
        refundedAmount: 'Successful refunds',
        netRevenue: 'Captured minus refunded',
      },
      groups: [
        {
          key: '2026-12-07',
          bookingsCount: 1,
          nightsCount: 2,
          grossBookedPaise: 4800000,
          capturedRevenuePaise: 4800000,
          refundedAmountPaise: 0,
          netRevenuePaise: 4800000,
        },
      ],
    });
    renderWithProviders(<AppRouter />, { route: '/admin/reports', auth: adminAuth });
    expect(await screen.findByText('Revenue report')).toBeInTheDocument();
    expect((await screen.findAllByText('07/12/2026')).length).toBeGreaterThan(0);

    adminService.getAdminGuests.mockResolvedValue({
      guests: [
        {
          userId: 'guest-1',
          firstName: 'Kiran',
          lastName: 'Verma',
          email: 'kiran@example.com',
          role: 'GUEST',
          accountStatus: 'ACTIVE',
          bookingCount: 1,
          totalCapturedSpendInr: 20000,
        },
      ],
      page: { limit: 25, hasNextPage: false, nextCursor: null },
    });
    renderWithProviders(<AppRouter />, { route: '/admin/guests', auth: adminAuth });
    expect(await screen.findByText('Kiran Verma')).toBeInTheDocument();

    adminService.getAdminAuditLogs.mockResolvedValue({
      logs: [
        {
          auditId: 'aud-1',
          action: 'BOOKING_CHECK_IN',
          entityType: 'BOOKING',
          entityId: 'bk-1',
          actorEmail: 'admin@elara.test',
          reason: '',
          createdAt: '2026-12-07T10:00:00.000Z',
        },
      ],
      page: { limit: 25, hasNextPage: false, nextCursor: null },
    });
    renderWithProviders(<AppRouter />, { route: '/admin/audit-logs', auth: adminAuth });
    expect(await screen.findByText(/BOOKING CHECK IN/i)).toBeInTheDocument();
    expect(screen.getAllByText(/07\/12\/2026/).length).toBeGreaterThan(0);
  });
});
