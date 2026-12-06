import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import LoginPage from './LoginPage.jsx';
import RegisterPage from './RegisterPage.jsx';
import { renderWithProviders } from '../../test/test-utils.jsx';

describe('Authentication accessibility', () => {
  it('validates LoginPage fields, focuses first invalid field, and toggles password visibility accessibly', async () => {
    const user = userEvent.setup();
    renderWithProviders(<LoginPage />);

    await user.click(screen.getByRole('tab', { name: /password/i }));

    const toggleBtn = screen.getByRole('button', { name: /show password/i });
    expect(toggleBtn).toHaveAttribute('aria-pressed', 'false');
    await user.click(toggleBtn);
    expect(screen.getByRole('button', { name: /hide password/i })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByLabelText(/^password$/i, { selector: 'input' })).toHaveAttribute('type', 'text');

    await user.click(screen.getByRole('button', { name: /sign in as guest/i }));

    const identifierInput = screen.getByLabelText(/email or mobile number/i);
    expect(identifierInput).toHaveAttribute('aria-invalid', 'true');
    expect(identifierInput).toHaveFocus();
    expect(screen.getByText(/enter your email address or mobile number/i)).toBeInTheDocument();
  });

  it('validates RegisterPage fields and focuses the first invalid field on failed submit', async () => {
    const user = userEvent.setup();
    renderWithProviders(<RegisterPage />);

    await user.click(screen.getByRole('button', { name: /create guest account/i }));

    const firstName = screen.getByLabelText(/first name/i);
    expect(firstName).toHaveAttribute('aria-invalid', 'true');
    expect(firstName).toHaveFocus();
    expect(screen.getByText(/first name is required/i)).toBeInTheDocument();
  });
});
