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
  getAdminOperationsHealth: vi.fn(),
  getAdminOperationsErrors: vi.fn(),
  getAdminFailedPayments: vi.fn(),
}));

const adminAuth = {
  user: { userId: 'admin-1', email: 'admin@elara.test', role: 'ADMIN' },
  loading: false,
  isAdmin: true,
  signOut: vi.fn(),
};

const baseHealth = {
  status: 'degraded',
  timestamp: '2026-12-06T12:00:00.000Z',
  uptimeSeconds: 120,
  nodeVersion: 'v22.18.0',
  environment: 'test',
  dataStore: { type: 'memory', status: 'ok', lastCheckMs: 1.5 },
  providers: {
    email: { provider: 'brevo-api', status: 'degraded', consecutiveFailures: 2, lastFailureCategory: 'timeout', lastLatencyMs: 320 },
    sms: { provider: 'indiahost', status: 'configured', consecutiveFailures: 0, lastFailureCategory: null, lastLatencyMs: 85 },
    s3: { configured: false, status: 'disabled' },
    cloudinary: { configured: false, status: 'disabled' },
  },
  metrics: {
    runtimeLocal: true,
    note: 'In-process metrics are runtime-local and reset when a serverless or Node.js instance restarts.',
    requestSummary: {
      totalRequests: 42,
      fourXxCount: 3,
      fiveXxCount: 1,
      errorRate: 0.0238,
      inFlightRequests: 0,
      avgLatencyMs: 18.4,
      p50LatencyMs: 12.1,
      p95LatencyMs: 45.2,
      p99LatencyMs: 78.0,
    },
    bookingSummary: { created: 5, confirmed: 3, cancelled: 1, expired: 0, rejected: 1, roomUnavailable: 1 },
    paymentSummary: { attempts: 4, successes: 3, failures: 1, retries: 1, refundSuccesses: 0, refundFailures: 0 },
    otpSummary: { requests: 6, verificationSuccesses: 5, verificationFailures: 1, expired: 0, rateLimited: 0, deliveryFailures: 1 },
    dynamodbSummary: { operations: 0, errors: 0, errorRate: 0, throttles: 0, conditionalFailures: 0, avgLatencyMs: 0, p95LatencyMs: 0 },
  },
  alerts: { enabled: false, webhookConfigured: false, activeAlertCount: 1, recentAlerts: [] },
};

describe('AdminOperationsPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('redirects non-admin users away from /admin/operations', async () => {
    renderWithProviders(<AppRouter />, {
      route: '/admin/operations',
      auth: { user: { userId: 'guest-1', role: 'GUEST' }, loading: false, isAdmin: false, signOut: vi.fn() },
    });

    await waitFor(() => {
      expect(screen.queryByRole('heading', { name: /System Health/i })).not.toBeInTheDocument();
    });
  });

  it('shows loading state then renders degraded provider state, failed payments, and grouped errors', async () => {
    let resolveHealth;
    adminService.getAdminOperationsHealth.mockImplementation(
      () => new Promise((resolve) => { resolveHealth = resolve; })
    );
    adminService.getAdminOperationsErrors.mockResolvedValue({
      totalGroups: 1,
      items: [
        {
          errorCode: 'EMAIL_PROVIDER_CONNECTION_FAILED',
          errorName: 'AppError',
          route: '/api/auth/register',
          method: 'POST',
          operation: 'auth',
          statusClass: '5xx',
          severity: 'critical',
          count: 2,
          lastRequestId: 'req-err-1',
          lastSeen: '2026-12-06T12:00:00.000Z',
        },
      ],
    });
    adminService.getAdminFailedPayments.mockResolvedValue({
      total: 1,
      items: [
        {
          bookingId: 'bk-fail-1234',
          bookingReference: 'BK-FAIL-',
          amount: 12000,
          currency: 'INR',
          paymentStatus: 'FAILED',
          bookingStatus: 'PENDING_PAYMENT',
          failureCode: 'DEMO_PAYMENT_FAILED',
          retryCount: 1,
          requestId: 'req-pay-1',
          isSimulated: true,
          paymentMode: 'SIMULATED',
          updatedAt: '2026-12-06T12:00:00.000Z',
        },
      ],
    });

    renderWithProviders(<AppRouter />, { route: '/admin/operations', auth: adminAuth });

    expect(screen.getByLabelText('Operational health loading')).toBeInTheDocument();

    resolveHealth(baseHealth);

    expect(await screen.findByRole('heading', { name: /System Health & Telemetry/i })).toBeInTheDocument();
    expect(screen.getByLabelText(/Overall system status: degraded/i)).toBeInTheDocument();
    expect(screen.getByLabelText('Active operational alerts')).toHaveTextContent(/Email provider is experiencing errors/i);
    expect(screen.getByText('DEMO_PAYMENT_FAILED')).toBeInTheDocument();
    expect(screen.getByText('SIMULATED')).toBeInTheDocument();
    expect(screen.getByText('EMAIL_PROVIDER_CONNECTION_FAILED')).toBeInTheDocument();
  });

  it('refreshes data on button click and cleans up polling timer on unmount', async () => {
    const clearSpy = vi.spyOn(globalThis, 'clearInterval');
    adminService.getAdminOperationsHealth.mockResolvedValue({ ...baseHealth, status: 'ok' });
    adminService.getAdminOperationsErrors.mockResolvedValue({ totalGroups: 0, items: [] });
    adminService.getAdminFailedPayments.mockResolvedValue({ total: 0, items: [] });

    const user = userEvent.setup();
    const { unmount } = renderWithProviders(<AppRouter />, {
      route: '/admin/operations',
      auth: adminAuth,
    });

    await screen.findByRole('heading', { name: /System Health & Telemetry/i });
    await user.click(screen.getByRole('button', { name: /Refresh/i }));

    await waitFor(() => {
      expect(adminService.getAdminOperationsHealth).toHaveBeenCalledWith({ refresh: 'true' });
    });

    unmount();
    expect(clearSpy).toHaveBeenCalled();
    clearSpy.mockRestore();
  });
});
