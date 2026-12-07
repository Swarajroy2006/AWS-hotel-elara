import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import AppRouter from '../../routes/AppRouter.jsx';
import * as adminService from '../../services/api/adminService.js';
import { renderWithProviders } from '../../test/test-utils.jsx';

vi.mock('../../services/api/adminService.js', () => ({
  deleteAdminRoomImage: vi.fn(),
  getAdminBookings: vi.fn(),
  getAdminDashboard: vi.fn(),
  getAdminRooms: vi.fn(),
  saveAdminRoom: vi.fn(),
  setAdminRoomStatus: vi.fn(),
  updateAdminBookingStatus: vi.fn(),
  uploadAdminRoomImage: vi.fn(),
}));

const adminAuth = { user: { email: 'admin@example.com' }, isAdmin: true };

describe('Admin separate pages navigation', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    adminService.getAdminDashboard.mockResolvedValue({
      paymentMode: 'test',
      paymentConfigured: true,
    });
    adminService.getAdminRooms.mockResolvedValue([
      {
        roomId: 'room-1',
        name: 'Garden Canopy Suite',
        category: 'Suite',
        pricePerNight: 12000,
        maxOccupancy: 2,
        status: 'ACTIVE',
        amenities: [],
        features: [],
      },
    ]);
    adminService.getAdminBookings.mockResolvedValue([]);
  });

  it('opens Test payments as a separate page from admin navigation', async () => {
    const user = userEvent.setup();
    renderWithProviders(<AppRouter />, {
      route: '/admin',
      auth: adminAuth,
    });

    expect(await screen.findByRole('heading', { name: 'Management overview' })).toBeInTheDocument();
    expect(document.title).toBe('Admin Overview | Hotel Elara');

    await user.click(screen.getByRole('link', { name: 'Test payments' }));

    expect(await screen.findByRole('heading', { name: 'Test payment' })).toBeInTheDocument();
    expect(document.title).toBe('Admin Test Payments | Hotel Elara');
    expect(adminService.getAdminBookings).not.toHaveBeenCalled();
    expect(adminService.getAdminRooms).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Pay' })).toBeInTheDocument();
  });

  it('opens Rooms & suites as a separate page from admin navigation', async () => {
    const user = userEvent.setup();
    renderWithProviders(<AppRouter />, {
      route: '/admin',
      auth: adminAuth,
    });

    expect(await screen.findByRole('heading', { name: 'Management overview' })).toBeInTheDocument();

    await user.click(screen.getByRole('link', { name: 'Rooms & suites' }));

    expect(await screen.findByRole('heading', { name: 'Rooms and suites' })).toBeInTheDocument();
    expect(await screen.findByText('Garden Canopy Suite')).toBeInTheDocument();
    expect(document.title).toBe('Admin Rooms & Suites | Hotel Elara');
    expect(adminService.getAdminRooms).toHaveBeenCalledTimes(1);
    expect(adminService.getAdminBookings).not.toHaveBeenCalled();
  });

  it('redirects legacy ?view=rooms and ?view=payments URLs to their dedicated pages', async () => {
    renderWithProviders(<AppRouter />, {
      route: '/admin?view=rooms',
      auth: adminAuth,
    });

    expect(await screen.findByRole('heading', { name: 'Rooms and suites' })).toBeInTheDocument();
    await waitFor(() => {
      expect(document.title).toBe('Admin Rooms & Suites | Hotel Elara');
    });
    expect(adminService.getAdminDashboard).not.toHaveBeenCalled();
  });

  it('redirects legacy ?view=payments URL to the dedicated Test payments page', async () => {
    renderWithProviders(<AppRouter />, {
      route: '/admin?view=payments',
      auth: adminAuth,
    });

    expect(await screen.findByRole('heading', { name: 'Test payment' })).toBeInTheDocument();
    await waitFor(() => {
      expect(document.title).toBe('Admin Test Payments | Hotel Elara');
    });
    expect(adminService.getAdminDashboard).not.toHaveBeenCalled();
  });
});
