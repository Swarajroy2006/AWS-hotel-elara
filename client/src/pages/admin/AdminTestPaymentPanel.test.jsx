import { fireEvent, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import AdminTestPaymentPanel from './AdminTestPaymentPanel.jsx';
import { renderWithProviders } from '../../test/test-utils.jsx';

describe('AdminTestPaymentPanel', () => {
  it('lets an admin enter an amount, choose success, and see an explicit simulated result', async () => {
    const user = userEvent.setup();
    renderWithProviders(<AdminTestPaymentPanel />);

    await user.type(screen.getByLabelText('Amount (INR)'), '4500');
    await user.click(screen.getByRole('button', { name: 'Pay' }));
    expect(screen.getByText('Choose the payment result')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Simulate success' }));
    expect(screen.getByRole('status')).toHaveTextContent('Payment successful · simulated');
    expect(screen.getByRole('status')).toHaveTextContent('₹4,500');
    expect(screen.getByRole('status')).toHaveTextContent('No money was charged or transferred');
  });

  it('shows a simulated failure and rejects invalid amounts', async () => {
    const user = userEvent.setup();
    renderWithProviders(<AdminTestPaymentPanel />);

    await user.type(screen.getByLabelText('Amount (INR)'), '1200');
    await user.click(screen.getByRole('button', { name: 'Pay' }));
    await user.click(screen.getByRole('button', { name: 'Simulate failure' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Payment failed · simulated');
    expect(screen.getByRole('alert')).toHaveTextContent('No money was charged or transferred');

    await user.click(screen.getByRole('button', { name: 'Test another payment' }));
    const amountInput = screen.getByLabelText('Amount (INR)');
    fireEvent.change(amountInput, { target: { value: '1.5' } });
    fireEvent.submit(amountInput.closest('form'));
    expect(screen.getByRole('alert')).toHaveTextContent('Enter a whole amount greater than zero.');
  });
});
