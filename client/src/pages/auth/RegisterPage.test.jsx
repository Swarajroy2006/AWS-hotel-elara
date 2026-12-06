import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import RegisterPage from './RegisterPage.jsx';
import * as authService from '../../services/api/authService.js';
import { renderWithProviders } from '../../test/test-utils.jsx';

vi.mock('../../services/api/authService.js', () => ({
  registerGuest: vi.fn(), resendRegistrationOtp: vi.fn(), verifyRegistrationContact: vi.fn(),
}));

describe('RegisterPage OTP flow', () => {
  it('registers, resends, and confirms the verification code', async () => {
    const user = userEvent.setup();
    authService.registerGuest.mockResolvedValue({ message: 'Check your inbox', resendAfterSeconds: 0 });
    authService.resendRegistrationOtp.mockResolvedValue({ message: 'Code resent', resendAfterSeconds: 0 });
    authService.verifyRegistrationContact.mockResolvedValue({ message: 'Verified' });
    renderWithProviders(<RegisterPage />);
    await user.type(screen.getByLabelText(/first name/i), 'Ada');
    await user.type(screen.getByLabelText(/last name/i), 'Lovelace');
    await user.type(screen.getByLabelText(/email address/i), 'ada@example.com');
    await user.type(screen.getByLabelText(/^password$/i), 'StrongPassword1!');
    await user.type(screen.getByLabelText(/confirm password/i), 'StrongPassword1!');
    await user.click(screen.getByRole('button', { name: /create guest account/i }));
    expect(await screen.findByText('Check your inbox')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /resend code/i }));
    expect(authService.resendRegistrationOtp).toHaveBeenCalled();
    await user.type(screen.getByLabelText(/verification code/i), '123456');
    await user.click(screen.getByRole('button', { name: /verify registration/i }));
    await waitFor(() => expect(authService.verifyRegistrationContact).toHaveBeenCalledWith({
      channel: 'email', contact: 'ada@example.com', code: '123456',
    }));
  });

  it('blocks invalid form submission with field errors', async () => {
    const user = userEvent.setup();
    renderWithProviders(<RegisterPage />);
    await user.click(screen.getByRole('button', { name: /create guest account/i }));
    expect(await screen.findByText('First name is required.')).toBeInTheDocument();
    expect(authService.registerGuest).not.toHaveBeenCalled();
  });
});
