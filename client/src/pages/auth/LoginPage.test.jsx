import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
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

describe('LoginPage OTP flow', () => {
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

  it('shows provider errors without losing the form', async () => {
    const user = userEvent.setup();
    authService.sendLoginOtp.mockRejectedValue({ response: { data: { error: { message: 'Provider unavailable' } } } });
    renderWithProviders(<LoginPage />);
    await user.type(screen.getByLabelText(/email or mobile/i), 'guest@example.com');
    await user.click(screen.getByRole('button', { name: /send sign-in code/i }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Provider unavailable');
    expect(screen.getByLabelText(/email or mobile/i)).toHaveValue('guest@example.com');
  });
});
