import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import AdminDashboardPage from './AdminDashboardPage.jsx';
import AdminLayout from '../../layouts/AdminLayout.jsx';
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

describe('AdminDashboardPage demo payments', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    adminService.getAdminDashboard.mockResolvedValue({
      paymentSimulationEnabled: true,
    });
    adminService.getAdminRooms.mockResolvedValue([]);
    adminService.getAdminBookings.mockResolvedValue([]);
  });

  it('opens the demo payments information view from admin navigation', async () => {
    const user = userEvent.setup();
    renderWithProviders(
      <AdminLayout>
        <AdminDashboardPage />
      </AdminLayout>,
      {
        route: '/admin',
        auth: { user: { email: 'admin@example.com' }, isAdmin: true },
      }
    );

    await user.click(await screen.findByRole('link', { name: 'Test payments' }));

    expect(await screen.findByRole('heading', { name: 'Test payment' })).toBeInTheDocument();
    expect(adminService.getAdminBookings).not.toHaveBeenCalled();
    expect(screen.queryByRole('button', { name: /^(pay|checkout|create booking)/i })).not.toBeInTheDocument();
  });
});
