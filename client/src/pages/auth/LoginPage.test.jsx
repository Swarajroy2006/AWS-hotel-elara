import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import LoginPage from './LoginPage.jsx';
import * as authService from '../../services/api/authService.js';
import { renderWithProviders } from '../../test/test-utils.jsx';

vi.mock('../../services/api/authService.js', () => ({
  sendLoginOtp: vi.fn(),
  verifyLoginOtp: vi.fn(),
  resendRegistrationOtp: vi.fn(),
  verifyRegistrationContact: vi.fn(),
}));

function LoginRoutes() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/admin/login" element={<LoginPage adminMode />} />
      <Route path="/account" element={<p>Guest account page</p>} />
      <Route path="/admin" element={<p>Admin dashboard</p>} />
      <Route path="/rooms" element={<p>Rooms page</p>} />
    </Routes>
  );
}

describe('LoginPage OTP flow', () => {
  it('redirects an authenticated guest away from the guest login page', () => {
    renderWithProviders(<LoginRoutes />, {
      route: '/login',
      auth: { user: { userId: 'guest-1' } },
    });

    expect(screen.getByText('Guest account page')).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Guest Login' })).not.toBeInTheDocument();
  });

  it('redirects an authenticated admin away from the admin login page', () => {
    renderWithProviders(<LoginRoutes />, {
      route: '/admin/login',
      auth: { user: { userId: 'admin-1' }, isAdmin: true },
    });

    expect(screen.getByText('Admin dashboard')).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Admin Login' })).not.toBeInTheDocument();
  });

  it('sends an authenticated guest to a safe requested page', () => {
    renderWithProviders(<LoginRoutes />, {
      route: '/login?next=%2Frooms',
      auth: { user: { userId: 'guest-1' } },
    });

    expect(screen.getByText('Rooms page')).toBeInTheDocument();
  });

  it('waits for session verification before showing the login form', () => {
    renderWithProviders(<LoginRoutes />, {
      route: '/login',
      auth: { loading: true },
    });

    expect(screen.getByRole('status')).toHaveTextContent('Verifying your account');
    expect(screen.queryByRole('heading', { name: 'Guest Login' })).not.toBeInTheDocument();
  });

  it('requests, resends, and verifies a login OTP', async () => {
    const user = userEvent.setup();
    authService.sendLoginOtp.mockResolvedValue({ message: 'Code sent', resendAfterSeconds: 0 });
    authService.verifyLoginOtp.mockResolvedValue({ isAdmin: false });
    const refreshUser = vi.fn();
    renderWithProviders(<LoginPage />, { auth: { refreshUser } });

    await user.type(screen.getByLabelText(/email or mobile/i), 'guest@example.com');
    await user.click(screen.getByRole('button', { name: /send sign-in code/i }));
    expect(authService.sendLoginOtp).toHaveBeenCalledWith({ channel: 'email', contact: 'guest@example.com' });
    expect(await screen.findByRole('status')).toHaveTextContent('Code sent');

    await user.type(screen.getByLabelText(/verification code/i), '123456');
    await user.click(screen.getByRole('button', { name: /verify and sign in/i }));
    await waitFor(() => expect(authService.verifyLoginOtp).toHaveBeenCalledWith({
      channel: 'email', contact: 'guest@example.com', code: '123456',
    }));
    expect(refreshUser).toHaveBeenCalled();
  });

  it('allows switching OTP channel between Email and Mobile', async () => {
    const user = userEvent.setup();
    authService.sendLoginOtp.mockResolvedValue({ message: 'SMS code sent', resendAfterSeconds: 30 });
    renderWithProviders(<LoginPage />);

    const mobileBtn = screen.getByRole('button', { name: 'Mobile' });
    expect(screen.getByRole('button', { name: 'Email' })).toHaveAttribute('aria-pressed', 'true');
    await user.click(mobileBtn);
    expect(mobileBtn).toHaveAttribute('aria-pressed', 'true');

    await user.type(screen.getByLabelText(/email or mobile/i), '+919876543210');
    await user.click(screen.getByRole('button', { name: /send sign-in code/i }));
    expect(authService.sendLoginOtp).toHaveBeenCalledWith({
      channel: 'sms',
      contact: '+919876543210',
    });
  });

  it('shows provider errors without losing the form', async () => {
    const user = userEvent.setup();
    authService.sendLoginOtp.mockRejectedValue({ response: { data: { error: { message: 'Provider unavailable' } } } });
    renderWithProviders(<LoginPage />);
    await user.type(screen.getByLabelText(/email or mobile/i), 'guest@example.com');
    await user.click(screen.getByRole('button', { name: /send sign-in code/i }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Provider unavailable');
    expect(screen.getByLabelText(/email or mobile/i)).toHaveValue('guest@example.com');
  });

  it('offers account creation when the email has no registered account', async () => {
    const user = userEvent.setup();
    authService.sendLoginOtp.mockRejectedValue({
      response: {
        data: {
          error: {
            code: 'ACCOUNT_NOT_FOUND',
            message: 'No account found for this email or mobile number. Create an account first.',
          },
        },
      },
    });
    renderWithProviders(<LoginPage />);

    await user.type(screen.getByLabelText(/email or mobile/i), 'new@example.com');
    await user.click(screen.getByRole('button', { name: /send sign-in code/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent('No account found');
    expect(screen.getByRole('link', { name: 'Create account' })).toHaveAttribute('href', '/register');
  });
});
