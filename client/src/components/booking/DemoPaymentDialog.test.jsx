import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import DemoPaymentDialog from './DemoPaymentDialog.jsx';

const checkout = {
  bookingId: 'booking-123',
  amount: 72000,
  currency: 'INR',
  roomName: 'Garden Suite',
  holdExpiresAt: '2027-06-10T10:15:00.000Z',
};

describe('DemoPaymentDialog', () => {
  it('lets the guest choose success or failure and clearly states no money moves', () => {
    const onOutcome = vi.fn();
    const onClose = vi.fn();
    render(
      <DemoPaymentDialog
        checkout={checkout}
        busy={false}
        onOutcome={onOutcome}
        onClose={onClose}
      />
    );

    expect(screen.getByRole('dialog', { name: 'Demo payment' })).toBeInTheDocument();
    expect(screen.getByText(/no money is charged or transferred/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Simulate successful payment' }));
    fireEvent.click(screen.getByRole('button', { name: 'Simulate failed payment' }));
    fireEvent.click(screen.getByRole('button', { name: 'Not now' }));

    expect(onOutcome.mock.calls).toEqual([['success'], ['failure']]);
    expect(onClose).toHaveBeenCalledOnce();
  });
});
